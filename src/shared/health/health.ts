import { TEvent } from '../schemas/event'
import { getHealthStructureType, HealthStructure, HealthStructureTypes } from './healthStructure'
import { MedicalHealth } from './medical'
import { MedicalAccessibilityHealth } from './medicalAccessibility'
import { MedicalFiftyYearsHealth } from './medicalFiftyYears'

export const HealthOptions = [
  { value: 'medical', label: 'Medical only' },
  { value: 'medicalAccessibility', label: 'Medical & Accessibility' },
  { value: 'medicalFiftyYears', label: '50 Years Camp Medical & Accessibility' },
] satisfies { value: HealthStructureTypes; label: string }[]

const healthTypes: HealthStructure[] = [new MedicalHealth(), new MedicalAccessibilityHealth(), new MedicalFiftyYearsHealth()]

export const getHealthType = (event: TEvent): HealthStructure =>
  healthTypes.find((health) => health.typeName === getHealthStructureType(event)) ?? new MedicalHealth()
