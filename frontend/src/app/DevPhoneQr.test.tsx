import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, test } from 'vitest'
import { DevPhoneQr } from './DevPhoneQr'
import { qrGeometry } from '../features/groups/invitationLink'

test('shows the given URL as a QR code on request and closes again', async () => {
  const url = 'https://example-5173.app.github.dev/playgroups'
  render(<DevPhoneQr url={url} />)
  expect(screen.queryByRole('dialog')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Show phone QR code' }))

  const qr = await screen.findByRole('img', { name: 'QR code with the current page URL' })
  expect(qr.querySelector('path')).toHaveAttribute('d', qrGeometry(url).path)
  expect(screen.getByText(url)).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

test('encodes the current page URL by default', () => {
  render(<DevPhoneQr />)
  fireEvent.click(screen.getByRole('button', { name: 'Show phone QR code' }))
  expect(screen.getByText(window.location.href)).toBeInTheDocument()
})
