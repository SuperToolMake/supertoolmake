<div align="center">
    <img alt="SuperToolMake" src="docs/logo.svg" width="60" />
</div>
<h1 align="center">
  SuperToolMake
</h1>

<h3 align="center">
  The lightweight app builder
</h3>
<p align="center">
  SuperToolMake is an open source low-code platform for quickly building forms and web apps, with built-in RBAC.
</p>
<p align="center">
  <a href="https://github.com/SuperToolMake/supertoolmake/discussions/218">Read the V3 announcement and watch the SQL and REST editor tour</a>
</p>

---

<h3>
  Connect your SQL tables
</h3>
<img alt="SQL editor showing a PostgreSQL query and seven recent bird sightings" src="docs/sql-tables.png" width="1440" />

Visualise your data tables, write SQL queries, and control data access to your end-users.

*PostgreSQL*, *MySQL* and *SQL Server* supported.

---

<h3>
  Connect to APIs
</h3>
<img alt="REST editor showing a JSON POST request to record a sighting and the HTTP 201 response" src="docs/apis.png" width="1440" />

Create REST requests or import them from cURL or OpenAPI. Send a request and preview the response directly below the editor.

---

<h3>
  App and Form builder
</h3>
<img alt="Form builder showing a new sighting form and its field settings" src="docs/apps.png" width="1440" />

Quickly build end-user forms, with the flexibility to add more advanced features if needed.

Integrates with any of your SQL tables or APIs, including controlled access with customizable RBAC.  

---

<h3>
  Why SuperToolMake?
</h3>
Other low-code platforms such as Appsmith and Tooljet recommend a minimum of 8GB of RAM when self-hosting. 

Budibase is a little better, but still recommends 6GB. 

SuperToolMake considers a lightweight and modular approach, focusing on the core app builder and data interface experience, with the option to connect to external workflow systems as needed.

**SuperToolMake has a total memory footprint under 0.5GB, and comfortably runs on a 1GB box.**

Currently I am running an app on *Scaleway Stardust*, which costs ~ €4.50/month: <a href="https://app.gullinfo.org/larus/app" target=_blank>https://app.gullinfo.org/app/larus</a>

I am also using [Supabase](https://supabase.com/) as my Postgres provider.

---

<h3>
    A lightweight fork of Budibase
</h3>

SuperToolMake was created as a lightweight fork of <a href="https://github.com/Budibase/budibase">Budibase</a> in late 2025.

Read the license for more detail.

> [!NOTE]
> Over the past few months I've been keeping SuperToolMake somewhat up-to-date with relevant Budibase features,
> however the two codebases have now diverged enough to make this increasingly awkward.
>
> As of SuperToolMake **2.6.0**, I will no longer sync changes from Budibase with the exception of critical vulnerability fixes. 

---

<h3>
  Running via Docker
</h3>
<p>
  A single image container is provided under <a href="https://github.com/SuperToolMake/supertoolmake/pkgs/container/supertoolmake">Packages</a>. 
  <br />Pull down the latest image.

If you are not using _Docker Desktop_, you can use [Colima](https://github.com/abiosoft/colima).
<br />Run `colima start` to spin up the docker runtime.

Run the container with the command:

```
docker run -d -t \
  --name=supertoolmake \
  -p 10000:80 \
  -v /local/path/data:/data \
  -v /local/path/data:/opt/couchdb/data \
  --restart unless-stopped \
  ghcr.io/supertoolmake/supertoolmake:latest
```

</p>

### Running via Docker Swarm

For production deployments requiring high availability and zero-downtime updates. This setup utilizes Swarm's built-in Routing Mesh to manage traffic and rolling updates automatically.

#### Prerequisites
Ensure Docker Engine is installed and Swarm mode is initialized on your host. You can initialize a single-node swarm (which you can expand later) by running `docker swarm init`.

#### Creating the service
Instead of docker run, use docker service create. Note that named volumes are used here for persistent data; ensure the volume my-vol exists or let Docker create it automatically. The following command sets up the service with the necessary port mapping and volume mounts:

```
docker service create --name supertoolmake --replicas 1 --publish 10000:80 --mount type=volume,source=my-vol,target=/data --mount type=volume,source=my-vol,target=/opt/couchdb/data --update-delay 10s ghcr.io/supertoolmake/supertoolmake:latest
```

#### Performing rolling updates
To update to a new version without downtime, simply run:

```
docker service update --update-delay 45s --force --image ghcr.io/supertoolmake/supertoolmake:latest supertoolmake
```

Swarm will automatically start the new container, verify it is healthy, and then stop the old one.

#### Managing environment variables
To pass environment variables, use the --env flag during creation (e.g., --env MY_VAR=value). To update environment variables later, you must re-run `docker service update --env ...`, which triggers a rolling restart of the service.

---

<h3>
  Local development
</h3>
<p>
  Ensure your IDE has permissions for mounting the volumes defined in <a href="/hosting/docker-compose.dev.yaml">docker-compose.dev.yaml</a>.
<br />For example, in macOS I had to do this via `Privacy & Security > Files & Folders`

</p>

<h4>Starting</h4>

`npm install --global corepack@0.37.0 && corepack enable` - one-time setup, provides the Yarn version pinned in package.json
<br />`yarn` - installs the dependencies
<br />`yarn dev` - runs SuperToolMake locally

You will know yarn dev has worked correctly when there are no build errors of course, but also you will see the following containers running:

- super-tool-nginx-dev
- super-tool-couchdb3-dev
- super-tool-redis-dev
- super-tool-minio-dev

Once the services are running, visit [localhost:10000/builder](http://localhost:10000/builder) and create an admin user.

<img alt="Create an admin user with an email address and password" src="docs/super_admin.png" width="480" />

The builder opens the Welcome app, where you can explore how to connect data, build screens and set permissions.

<img alt="V3 Welcome app with cards for connecting data, building screens and setting permissions" src="docs/welcome_app.png" width="1440" />


