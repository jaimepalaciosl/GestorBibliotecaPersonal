// Contrato de datos base de AGENTS.md (fuente única; no cambiar sin plan aprobado).

export interface ReadingGoal {
  id: string // '2027' (anual) o '2027-01' (mensual)
  year: number
  month?: number // 1-12; ausente = objetivo anual
  targetBooks: number
}