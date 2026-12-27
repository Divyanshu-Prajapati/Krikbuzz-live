// @vitest-environment jsdom
import { it, expect } from 'vitest'
import { render, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Login from './login'
it('labels the sign-in form and toggles visibility', () => {
  const view = render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>
  )
  const password = view.getByLabelText('Password')
  expect(password.type).toBe('password')
  fireEvent.click(view.getByLabelText('Show password'))
  expect(password.type).toBe('text')
})
