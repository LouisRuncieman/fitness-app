import { registerPlugin } from '@capacitor/core'

/*
 * What Garmin needs to let the app in. It is encrypted on the phone and stays out of the log, the
 * export and Android's backup, so a new phone needs a new key.
 */

export interface Connection {
  /** The Personal API key, made on Garmin's website. */
  key: string
  /** What the key was exchanged for. It works for a day. */
  token?: string
  /** When the token ends, in milliseconds. */
  until?: number
  /** Up to which day each kind of number was read. */
  read?: Record<string, string>
  /** The kinds Garmin has never had anything for, whose day in `read` therefore moves along. */
  never?: string[]
  /** The first day that was read back to. Another one in the settings reads it all again. */
  since?: string
  /** How far a read that was cut short got, and the latest day it had something for. */
  partial?: Record<string, { to: string; latest?: string }>
  /** The first day of the earlier years the user brought in, if any. */
  from?: string
  /** How far each kind of number has got through the year being brought in. */
  older?: Record<string, string>
  /** The year that could not all be read the last time. */
  olderFailed?: number
}

const Secrets = registerPlugin<{ read(): Promise<{ text?: string }>; write(options: { text?: string }): Promise<void> }>('Secrets')

export async function readConnection(): Promise<Connection | undefined> {
  const { text } = await Secrets.read()
  return text ? (JSON.parse(text) as Connection) : undefined
}

/** Without a connection, the stored one is deleted. */
export const writeConnection = (connection: Connection | undefined) => Secrets.write(connection ? { text: JSON.stringify(connection) } : {})
