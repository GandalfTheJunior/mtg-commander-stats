import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { AppThemeProvider } from '../../theme/AppThemeProvider'
import { NOTICE_DURATION, ParchmentNotice, type NoticeKind } from './ParchmentNotice'

test('notices leave after five seconds (#441)', () => {
  expect(NOTICE_DURATION).toBe(5000)
})

test.each([['success', 'status'], ['info', 'status'], ['error', 'alert']] as const)(
  'a %s notice is announced as %s and has a labeled close button', (kind: NoticeKind, role) => {
    const onClose = vi.fn()
    render(<AppThemeProvider><ParchmentNotice kind={kind} message="Hinweis" onClose={onClose} /></AppThemeProvider>)
    const sheet = screen.getByRole(role)
    expect(sheet).toHaveTextContent('Hinweis')
    expect(sheet).toHaveAttribute('data-notice-kind', kind)
    fireEvent.click(screen.getByRole('button', { name: 'Meldung schließen' }))
    expect(onClose).toHaveBeenCalledOnce()
  })
