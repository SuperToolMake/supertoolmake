export function makePartial(obj: any) {
  const newObj: any = {}
  for (const key of Object.keys(obj)) {
    if (typeof obj[key] === "object") {
      newObj[key] = makePartial(obj[key])
    } else {
      newObj[key] = obj[key]
    }
  }
  return expect.objectContaining(newObj)
}
