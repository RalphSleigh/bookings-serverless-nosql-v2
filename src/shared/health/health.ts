import { TEvent } from '../schemas/event'
import { getHealthStructureType, HealthStructure, HealthStructureTypes } from './healthStructure'
import { MedicalHealth } from './medical'
import { MedicalAccessibilityHealth } from './medicalAccessibility'

export const HealthOptions = [
  { value: 'medical', label: 'Medical only' },
  { value: 'medicalAccessibility', label: 'Medical & Accessibility' },
] satisfies { value: HealthStructureTypes; label: string }[]

const healthTypes: HealthStructure[] = [new MedicalHealth(), new MedicalAccessibilityHealth()]

export const getHealthType = (event: TEvent): HealthStructure =>
  healthTypes.find((health) => health.typeName === getHealthStructureType(event)) ?? new MedicalHealth()
