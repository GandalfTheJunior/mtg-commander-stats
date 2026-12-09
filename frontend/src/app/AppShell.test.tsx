import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { AppShell } from './AppShell'
import { AppThemeProvider } from '../theme/AppThemeProvider'

test('the felt header and navigation keep the wordmark, account menu and current page accessible (#406)', () => {
  render(<AppThemeProvider><MemoryRouter initialEntries={['/playgroups']}>
    <AppShell user={{ id: 'u1', username: 'gandalf' }} notice={null} onLogout={() => {}}>Inhalt</AppShell>
  </MemoryRouter></AppThemeProvider>)
  const header = screen.getByRole('banner')
  expect(header).toHaveAttribute('data-felt-header')
  expect(within(header).getByRole('heading', { level: 1, name: 'MTG Commander Stats' })).toBeInTheDocument()
  expect(within(header).getByRole('button', { name: 'gandalf' })).toHaveAttribute('aria-haspopup', 'menu')
  // The navigation is its own felt landmark next to the header, with the current page marked.
  expect(within(header).queryByRole('navigation')).toBeNull()
  const navigation = screen.getByRole('navigation', { name: 'Main navigation' })
  expect(navigation).toHaveAttribute('data-felt-navigation')
  // #433: Playgroups and Decks are the only destinations.
  expect(within(navigation).getAllByRole('link').map(link => link.textContent)).toEqual(['Playgroups', 'Decks'])
  expect(within(navigation).getByRole('link', { name: 'Playgroups' })).toHaveAttribute('aria-current', 'page')
  expect(within(navigation).getByRole('link', { name: 'Decks' })).not.toHaveAttribute('aria-current')
})
