import bcrypt from "bcrypt"
import env from "../environment"

export * from "../docIds/newid"

const SALT_ROUNDS = Number(env.SALT_ROUNDS || 10)

export async function hash(data: string) {
  const salt = await bcrypt.genSalt(SALT_ROUNDS)
  return bcrypt.hash(data, salt)
}

export async function compare(data: string, encrypted: string) {
  return bcrypt.compare(data, encrypted)
}
