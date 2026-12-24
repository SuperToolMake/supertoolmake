import net from "node:net"
import { ConfidentialClientApplication } from "@azure/msal-node"
import { utils as coreUtils, sql } from "@supertoolmake/backend-core"
import { utils } from "@supertoolmake/shared-core"
import {
  type ConnectionInfo,
  DatasourceFeature,
  DatasourceFieldType,
  type DatasourcePlus,
  type DatasourcePlusQueryResponse,
  type EnrichedQueryJson,
  type Integration,
  Operation,
  QueryType,
  type Schema,
  SourceName,
  SqlClient,
  type SqlQuery,
  type Table,
  type TableSchema,
  TableSourceType,
} from "@supertoolmake/types"
import sqlServer from "mssql"
import env from "../environment"
import { getReadableErrorMessage } from "./base/errorMapping"
import type { MSSQLColumn, MSSQLTablesResponse } from "./base/types"
import {
  buildExternalTableId,
  checkExternalTables,
  finaliseExternalTables,
  generateColumnDefinition,
  getSqlQuery,
  HOST_ADDRESS,
} from "./utils"

const Sql = sql.Sql

const DEFAULT_SCHEMA = "dbo"

interface SocketTarget {
  host: string
  port: number
}

export async function connectToSafeHost({
  host,
  port,
  signal,
}: SocketTarget & { signal?: AbortSignal }): Promise<net.Socket> {
  const ip = await coreUtils.resolveSafeHostIp(host)
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host: ip, port })
    const onAbort = () => socket.destroy(new Error("Connection aborted"))
    signal?.addEventListener("abort", onAbort, { once: true })
    socket.once("error", reject)
    socket.once("connect", () => {
      signal?.removeEventListener("abort", onAbort)
      socket.removeListener("error", reject)
      resolve(socket)
    })
  })
}

enum MSSQLConfigAuthType {
  AZURE_ACTIVE_DIRECTORY = "Azure Active Directory",
  NTLM = "NTLM",
}

interface BasicMSSQLConfig {
  user: string
  password: string
  server: string
  port: number | string
  database: string
  schema: string
  encrypt?: boolean
  authType?: MSSQLConfigAuthType
}

interface AzureADMSSQLConfig extends BasicMSSQLConfig {
  authType: MSSQLConfigAuthType.AZURE_ACTIVE_DIRECTORY
  adConfig: {
    clientId: string
    clientSecret: string
    tenantId: string
  }
}

interface NTLMMSSQLConfig extends BasicMSSQLConfig {
  authType: MSSQLConfigAuthType.NTLM
  ntlmConfig: {
    domain?: string
    trustServerCertificate?: boolean
  }
}

type MSSQLConfig =
  | (BasicMSSQLConfig & { authType?: undefined })
  | AzureADMSSQLConfig
  | NTLMMSSQLConfig

const SCHEMA: Integration = {
  docs: "https://github.com/tediousjs/node-mssql",
  plus: true,
  description:
    "Microsoft SQL Server is a relational database management system developed by Microsoft. ",
  friendlyName: "MS SQL Server",
  type: "Relational",
  features: {
    [DatasourceFeature.CONNECTION_CHECKING]: true,
    [DatasourceFeature.FETCH_TABLE_NAMES]: true,
  },
  datasource: {
    user: {
      type: DatasourceFieldType.STRING,
      required: true,
    },
    password: {
      type: DatasourceFieldType.PASSWORD,
      required: true,
    },
    server: {
      type: DatasourceFieldType.STRING,
      default: HOST_ADDRESS,
    },
    port: {
      type: DatasourceFieldType.NUMBER,
      required: false,
      default: 1433,
    },
    database: {
      type: DatasourceFieldType.STRING,
      default: "root",
    },
    schema: {
      type: DatasourceFieldType.STRING,
      default: DEFAULT_SCHEMA,
    },
    encrypt: {
      type: DatasourceFieldType.BOOLEAN,
      default: true,
    },
    authType: {
      type: DatasourceFieldType.SELECT,
      display: "Advanced auth",
      config: {
        options: [MSSQLConfigAuthType.AZURE_ACTIVE_DIRECTORY, MSSQLConfigAuthType.NTLM],
      },
    },
    adConfig: {
      type: DatasourceFieldType.FIELD_GROUP,
      default: true,
      display: "Configure Active Directory",
      hidden: `'{{authType}}' !== '${MSSQLConfigAuthType.AZURE_ACTIVE_DIRECTORY}'`,
      config: {
        openByDefault: true,
        nestedFields: true,
      },
      fields: {
        clientId: {
          type: DatasourceFieldType.STRING,
          required: true,
          display: "Client ID",
        },
        clientSecret: {
          type: DatasourceFieldType.PASSWORD,
          required: true,
          display: "Client secret",
        },
        tenantId: {
          type: DatasourceFieldType.STRING,
          required: true,
          display: "Tenant ID",
        },
      },
    },
    ntlmConfig: {
      type: DatasourceFieldType.FIELD_GROUP,
      default: true,
      display: "Configure NTLM",
      hidden: `'{{authType}}' !== '${MSSQLConfigAuthType.NTLM}'`,
      config: {
        openByDefault: true,
        nestedFields: true,
      },
      fields: {
        domain: {
          type: DatasourceFieldType.STRING,
          required: true,
          display: "Domain",
        },
        trustServerCertificate: {
          type: DatasourceFieldType.BOOLEAN,
          required: false,
          display: "Trust server certificate",
        },
      },
    },
  },
  query: {
    create: {
      type: QueryType.SQL,
    },
    read: {
      type: QueryType.SQL,
    },
    update: {
      type: QueryType.SQL,
    },
    delete: {
      type: QueryType.SQL,
    },
  },
}

class SqlServerIntegration extends Sql implements DatasourcePlus {
  private readonly config: MSSQLConfig
  private index = 0
  private client?: sqlServer.ConnectionPool

  MASTER_TABLES = [
    "spt_fallback_db",
    "spt_fallback_dev",
    "spt_fallback_usg",
    "spt_monitor",
    "MSreplication_options",
  ]
  TABLES_SQL = "SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE='BASE TABLE'"

  constructor(config: MSSQLConfig) {
    super(SqlClient.MS_SQL)
    this.config = config
  }

  async testConnection() {
    const response: ConnectionInfo = {
      connected: false,
    }
    try {
      await this.connect()
      response.connected = true
    } catch (e: any) {
      response.error = e.message
    }
    return response
  }

  getBindingIdentifier(): string {
    return `@p${this.index++}`
  }

  getStringConcat(parts: string[]): string {
    return `concat(${parts.join(", ")})`
  }

  async connect() {
    try {
      // if encrypt is undefined, then default is to encrypt
      const encrypt = this.config.encrypt === undefined || this.config.encrypt
      const port = Number(this.config.port)
      const namedServer = /^(.*)\\(.*)$/.exec(this.config.server)
      const host = namedServer ? namedServer[1] : this.config.server
      const ip = await coreUtils.resolveSafeHostIp(host)
      const clientCfg: sqlServer.config = {
        user: this.config.user,
        password: this.config.password,
        // Named-instance lookup is a UDP request, so pass the checked IP.
        server: namedServer ? `${ip}\\${namedServer[2]}` : this.config.server,
        database: this.config.database,
        port,
        options: {
          ...(namedServer && !net.isIP(host) && { serverName: host }),
          connector: (target?: SocketTarget, _lookup?: unknown, signal?: AbortSignal) =>
            connectToSafeHost({
              host: target?.host ?? host,
              port: target?.port ?? port,
              signal,
            }),
          encrypt,
          enableArithAbort: true,
          requestTimeout: env.QUERY_THREAD_TIMEOUT,
          connectTimeout: env.QUERY_THREAD_TIMEOUT,
        },
      }
      if (encrypt) {
        clientCfg.options!.trustServerCertificate = true
      }

      switch (this.config.authType) {
        case MSSQLConfigAuthType.AZURE_ACTIVE_DIRECTORY: {
          const { clientId, tenantId, clientSecret } = this.config.adConfig || {}
          const clientApp = new ConfidentialClientApplication({
            auth: {
              clientId,
              authority: `https://login.microsoftonline.com/${tenantId}`,
              clientSecret,
            },
          })

          const response = await clientApp.acquireTokenByClientCredential({
            scopes: ["https://database.windows.net/.default"],
          })

          clientCfg.authentication = {
            type: "azure-active-directory-access-token",
            options: {
              token: response!.accessToken,
            },
          }
          break
        }
        case MSSQLConfigAuthType.NTLM: {
          const { domain, trustServerCertificate } = this.config.ntlmConfig || {}

          if (!domain) {
            throw Error("Domain must be provided for NTLM config")
          }

          clientCfg.authentication = {
            type: "ntlm",
            // @ts-expect-error - username and password not required for NTLM
            options: {
              domain,
            },
          }
          clientCfg.options ??= {}
          clientCfg.options.trustServerCertificate = Boolean(trustServerCertificate)
          break
        }
        case null:
        case undefined:
          break
        default:
          utils.unreachable(this.config)
      }

      const pool = new sqlServer.ConnectionPool(clientCfg)

      this.client = await pool.connect()
    } catch (err: any) {
      if (err?.originalError?.errors?.length) {
        const messages = []
        if (err.message) {
          messages.push(err.message)
        }
        messages.push(...err.originalError.errors.map((e: any) => e.message))
        throw new Error(messages.join("\n"))
      }

      throw err
    }
  }

  async internalQuery(query: SqlQuery, operation: string | undefined = undefined) {
    const client = this.client!
    const request = client.request()
    this.index = 0
    try {
      if (Array.isArray(query.bindings)) {
        let count = 0
        for (const binding of query.bindings) {
          request.input(`p${count++}`, binding)
        }
      }
      // this is a hack to get the inserted ID back,
      //  no way to do this with Knex nicely
      const sql =
        operation === Operation.CREATE ? `${query.sql}; SELECT SCOPE_IDENTITY() AS id;` : query.sql
      this.log(sql, query.bindings)
      return await request.query(sql)
    } catch (err: any) {
      const readableMessage = getReadableErrorMessage(SourceName.SQL_SERVER, err.number)
      if (readableMessage) {
        throw new Error(readableMessage, { cause: err })
      } else {
        throw new Error(err.message as string, { cause: err })
      }
    }
  }

  getDefinitionSQL(tableName: string, schemaName: string): SqlQuery {
    return {
      sql: `select *
            from INFORMATION_SCHEMA.COLUMNS
            where TABLE_NAME=@p0 AND TABLE_SCHEMA=@p1`,
      bindings: [tableName, schemaName],
    }
  }

  getConstraintsSQL(tableName: string, schemaName: string): SqlQuery {
    return {
      sql: `SELECT * FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS AS TC
            INNER JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE AS KU
              ON TC.CONSTRAINT_TYPE = 'PRIMARY KEY' 
              AND TC.CONSTRAINT_NAME = KU.CONSTRAINT_NAME 
              AND TC.TABLE_SCHEMA = KU.TABLE_SCHEMA
            WHERE KU.TABLE_NAME=@p0 AND KU.TABLE_SCHEMA=@p1
            ORDER BY 
              KU.TABLE_NAME,
              KU.ORDINAL_POSITION`,
      bindings: [tableName, schemaName],
    }
  }

  getAutoColumnsSQL(tableName: string, schemaName: string): SqlQuery {
    return {
      sql: `SELECT
            COLUMNPROPERTY(OBJECT_ID(QUOTENAME(TABLE_SCHEMA)+'.'+QUOTENAME(TABLE_NAME)),COLUMN_NAME,'IsComputed')
              AS IS_COMPUTED,
            COLUMNPROPERTY(OBJECT_ID(QUOTENAME(TABLE_SCHEMA)+'.'+QUOTENAME(TABLE_NAME)), COLUMN_NAME, 'IsIdentity')
              AS IS_IDENTITY,
            *
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_NAME=@p0 AND TABLE_SCHEMA=@p1`,
      bindings: [tableName, schemaName],
    }
  }

  async runSQL(query: SqlQuery | string) {
    return (await this.internalQuery(getSqlQuery(query))).recordset
  }

  /**
   * Fetches the tables from the sql server database and assigns them to the datasource.
   * @param datasourceId - datasourceId to fetch
   * @param entities - the tables that are to be built
   */
  async buildSchema(datasourceId: string, entities: Record<string, Table>): Promise<Schema> {
    await this.connect()
    const tableInfo: MSSQLTablesResponse[] = await this.runSQL(this.TABLES_SQL)
    if (tableInfo == null || !Array.isArray(tableInfo)) {
      throw "Unable to get list of tables in database"
    }

    const schemaName = this.config.schema || DEFAULT_SCHEMA
    const tableNames = tableInfo
      .filter((record: any) => record.TABLE_SCHEMA === schemaName)
      .map((record: any) => record.TABLE_NAME)
      .filter((name: string) => this.MASTER_TABLES.indexOf(name) === -1)

    const tables: Record<string, Table> = {}
    for (const tableName of tableNames) {
      // get the column definition (type)
      const definition = await this.runSQL(this.getDefinitionSQL(tableName, schemaName))
      // find primary key constraints
      const constraints = await this.runSQL(this.getConstraintsSQL(tableName, schemaName))
      // find the computed and identity columns (auto columns)
      const columns: MSSQLColumn[] = await this.runSQL(
        this.getAutoColumnsSQL(tableName, schemaName)
      )
      const primaryKeys = constraints
        .filter((constraint: any) => constraint.CONSTRAINT_TYPE === "PRIMARY KEY")
        .map((constraint: any) => constraint.COLUMN_NAME)
      const autoColumns = columns
        .filter((col) => col.IS_COMPUTED || col.IS_IDENTITY)
        .map((col) => col.COLUMN_NAME)
      const requiredColumns = columns
        .filter((col) => col.IS_NULLABLE === "NO")
        .map((col) => col.COLUMN_NAME)

      const schema: TableSchema = {}
      for (const def of definition) {
        const name = def.COLUMN_NAME
        if (typeof name !== "string") {
          continue
        }
        const hasDefault = def.COLUMN_DEFAULT
        const isAuto = Boolean(autoColumns.find((col) => col === name))
        const required = Boolean(requiredColumns.find((col) => col === name))
        schema[name] = generateColumnDefinition({
          autocolumn: isAuto,
          name,
          presence: required && !isAuto && !hasDefault,
          externalType: def.DATA_TYPE,
        })
      }
      tables[tableName] = {
        _id: buildExternalTableId(datasourceId, tableName),
        type: "table",
        sourceId: datasourceId,
        sourceType: TableSourceType.EXTERNAL,
        primary: primaryKeys,
        name: tableName,
        schema,
      }
    }
    const externalTables = finaliseExternalTables(tables, entities)
    const errors = checkExternalTables(externalTables)
    return {
      tables: externalTables,
      errors,
    }
  }

  async queryTableNames() {
    const tableInfo: MSSQLTablesResponse[] = await this.runSQL(this.TABLES_SQL)
    const schema = this.config.schema || DEFAULT_SCHEMA
    return tableInfo
      .filter((record: any) => record.TABLE_SCHEMA === schema)
      .map((record: any) => record.TABLE_NAME)
      .filter((name: string) => this.MASTER_TABLES.indexOf(name) === -1)
  }

  async getTableNames() {
    await this.connect()
    return this.queryTableNames()
  }

  async read(query: SqlQuery | string) {
    await this.connect()
    const response = await this.internalQuery(getSqlQuery(query))
    return response.recordset
  }

  async create(query: SqlQuery | string) {
    await this.connect()
    const response = await this.internalQuery(getSqlQuery(query))
    return response.recordset || [{ created: true }]
  }

  async update(query: SqlQuery | string) {
    await this.connect()
    const response = await this.internalQuery(getSqlQuery(query))
    return response.recordset || [{ updated: true }]
  }

  async delete(query: SqlQuery | string) {
    await this.connect()
    const response = await this.internalQuery(getSqlQuery(query))
    return response.recordset || [{ deleted: true }]
  }

  async query(json: EnrichedQueryJson): Promise<DatasourcePlusQueryResponse> {
    const schema = this.config.schema
    await this.connect()
    if (schema && schema !== DEFAULT_SCHEMA) {
      json.schema = schema
    }
    const operation = this._operation(json)
    const queryFn = (query: any, op: string) => this.internalQuery(query, op)
    const processFn = (result: any) => {
      if (result.recordset) {
        return this.convertJsonStringColumns(json.table, result.recordset, json.tableAliases)
      }
      return [{ [operation]: true }]
    }
    return this.queryWithReturning(json, queryFn, processFn)
  }
}

export default {
  schema: SCHEMA,
  integration: SqlServerIntegration,
}
