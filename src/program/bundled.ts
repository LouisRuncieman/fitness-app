import csv from '../../program.csv?raw'
import { parseProgram } from './program'

export const program = parseProgram(csv)
