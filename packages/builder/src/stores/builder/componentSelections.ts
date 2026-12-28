import { get } from "svelte/store"
import { BudiStore, PersistenceType } from "../BudiStore"

export const componentSelections = new BudiStore<Record<string, string>>(
  {},
  { persistence: { type: PersistenceType.SESSION, key: "componentSelections" } }
)

export const rememberComponent = ({
  screenId,
  componentId,
}: {
  screenId: string
  componentId?: string
}) => {
  const selections = get(componentSelections)
  const id = componentId === `${screenId}-screen` ? undefined : componentId
  if (selections[screenId] === id) {
    return
  }

  const next = { ...selections }
  if (id) {
    next[screenId] = id
  } else {
    delete next[screenId]
  }
  componentSelections.set(next)
}
