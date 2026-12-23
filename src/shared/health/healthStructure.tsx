import type { TEvent, TEventHealthStructure } from '../schemas/event'

export type HealthStructureTypes = TEventHealthStructure
export interface HealthStructure {
  typeName: HealthStructureTypes
  PersonFormSection: React.FC<{ index: number }>
}
