export type Citation = { citation: string; line: number; path: string }

export const citationsIn = (_path: string, _text: string): Citation[] => []

export const scanFiles = async (_root: string, _files: string[]): Promise<Citation[]> => []

if (import.meta.main) process.exit(0)
