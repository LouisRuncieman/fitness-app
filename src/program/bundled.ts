import csv from '../../program.csv?raw'
import { parseProgram } from './program'

/** The program to start with, until another one is imported. See current.ts. */
export const bundledCsv = csv
export const program = parseProgram(csv)
