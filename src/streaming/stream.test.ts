import { Readable, type Transform } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import { describe, expect, test } from 'vitest'
import { jsonrepairTransform } from './stream'

describe('stream', () => {
  test('should create and pipe a jsonrepair transform', async () => {
    const input = new Readable()
    input.push("{name: 'John'}")
    input.push(null)

    const output = input.pipe(jsonrepairTransform())
    const result = await streamToChunks(output)
    expect(result).toEqual(['{"name": "John"}'])
  })

  test('should configure chunk size', async () => {
    const input = new Readable()
    input.push("{name: 'John'}")
    input.push(null)

    const output = input.pipe(jsonrepairTransform({ chunkSize: 4 }))
    const result = await streamToChunks(output)
    expect(result).toEqual(['{"na', 'me":', ' "Jo', 'hn"}'])
  })

  test('should decode a UTF-8 character split across input chunks', async () => {
    const bytes = Buffer.from('"é"')
    const source = Readable.from([bytes.subarray(0, 2), bytes.subarray(2)])
    const chunks = await streamToChunks(source.pipe(jsonrepairTransform()))
    expect(chunks).toEqual(['"é"'])
  })

  test('should flush incomplete UTF-8 before repairing an unfinished string', async () => {
    const source = Readable.from([Buffer.from([0x22, 0xc3])])
    const chunks = await streamToChunks(source.pipe(jsonrepairTransform()))
    expect(chunks).toEqual(['"\uFFFD"'])
  })

  test('should keep surrogate pairs together even at chunk size one', async () => {
    const source = Readable.from(['"😀"'])
    const chunks = await streamToChunks(source.pipe(jsonrepairTransform({ chunkSize: 1 })))
    expect(chunks).toEqual(['"', '😀', '"'])
  })

  test('should preserve UTF-8 bytes with the default chunk size', async () => {
    const bytes = Buffer.from('"é😀"')
    const output = Readable.from([bytes]).pipe(jsonrepairTransform())
    expect(await buffer(output)).toEqual(bytes)
  })

  test('should preserve UTF-8 bytes when both streams split characters', async () => {
    const bytes = Buffer.from('"é😀"')
    const source = Readable.from(Array.from(bytes, (byte) => Buffer.from([byte])))
    const output = source.pipe(jsonrepairTransform({ chunkSize: 1 }))
    expect(await buffer(output)).toEqual(bytes)
  })

  test('should configure buffer size, should throw error', async () => {
    return new Promise<void>((resolve) => {
      const input = new Readable()
      input.push("{name: 'John',      }")
      input.push(null)

      const output = input.pipe(jsonrepairTransform({ chunkSize: 4, bufferSize: 2 }))
      input.on('error', (err) => {
        console.log('Error', err)
      })

      streamToChunks(output)
        .then(() => {
          throw new Error('Should not succeed')
        })
        .catch((err) => {
          expect(err.toString()).toEqual(
            'Error: Cannot insert: start of the output is already flushed from the buffer'
          )
          resolve()
        })
    })
  })
})

function streamToChunks(stream: Transform): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const chunks: string[] = []

    stream.on('data', (chunk) => chunks.push(chunk.toString()))
    stream.on('error', (err) => reject(err))
    stream.on('end', () => resolve(chunks))
  })
}
