import type { TEvent, TEventHealthStructure } from '../schemas/event'

export type HealthStructureTypes = TEventHealthStructure

export const getHealthStructureType = (event: Pick<TEvent, 'healthStructure' | 'bigCampMode'>): HealthStructureTypes =>
  event.healthStructure ?? (event.bigCampMode ? 'medicalAccessibility' : 'medical')

export interface HealthStructure {
  typeName: HealthStructureTypes
  PersonFormSection: React.FC<{ index: number }>
}
