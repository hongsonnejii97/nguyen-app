import type { ComponentType } from 'react'

export interface AppModuleDefinition {
  id: string
  moduleCode: string
  name: string
  shortName: string
  description: string
  category: string
  badge?: string
  iconName: 'table-clean' | 'scan-pdf' | 'layers'
  headerHint?: {
    parts: { text: string; tone?: 'rose' | 'blue' | 'emerald' | 'strong' | 'muted' }[]
  }
  component: ComponentType
}
