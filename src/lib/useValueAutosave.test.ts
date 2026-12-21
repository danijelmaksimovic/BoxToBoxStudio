import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useValueAutosave } from './useValueAutosave'

const valid = () => true

describe('useValueAutosave', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('saves 1 s after the last change', async () => {
    const save = vi.fn().mockResolvedValue(undefined)
    const { result, rerender } = renderHook(({ v }) => useValueAutosave(v, save, valid), { initialProps: { v: { a: 1 } } })
    expect(result.current.state).toBe('saved')
    const next = { a: 2 }
    rerender({ v: next })
    expect(result.current.state).toBe('pending')
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(save).toHaveBeenCalledExactlyOnceWith(next)
    expect(result.current.state).toBe('saved')
  })

  it('does not save an invalid value', async () => {
    const save = vi.fn().mockResolvedValue(undefined)
    const { result, rerender } = renderHook(({ v }) => useValueAutosave(v, save, (x) => x.a > 0), { initialProps: { v: { a: 1 } } })
    rerender({ v: { a: -1 } })
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(save).not.toHaveBeenCalled()
    expect(result.current.state).toBe('invalid')
  })

  it('a save that failed without internet is sent again when the connection returns', async () => {
    const save = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue(undefined)
    const { result, rerender } = renderHook(({ v }) => useValueAutosave(v, save, valid), { initialProps: { v: { a: 1 } } })
    rerender({ v: { a: 2 } })
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(result.current.state).toBe('error')
    await act(async () => {
      window.dispatchEvent(new Event('online'))
      await vi.runAllTimersAsync()
    })
    expect(save).toHaveBeenCalledTimes(2)
    expect(result.current.state).toBe('saved')
  })
})
