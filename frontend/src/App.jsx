import { useEffect, useState } from 'react'
import { Routes, Route, Navigate, useParams } from 'react-router-dom'
import { Auth } from './hooks/useAuth'
import { refresh } from './services/http'
import AppHeader from './components/appHeader/appHeader'
import MatchCentre from './pages/matchCentre/matchCentre'
import Matches from './pages/matches/matches'
import Profile from './pages/profile/profile'
import LoginPage from './pages/loginPage/loginPage'
import SignupPage from './pages/signupPage/signupPage'
import Admin from './pages/admin/admin'
import NotFound from './pages/notFound/notFound'
import { tabs } from './routes/tabs'
function Room() {
  const { id } = useParams()
  return <MatchCentre key={id} id={id} />
}
export default function App() {
  const [user, setUser] = useState(undefined)
  const [theme, change] = useState(
    () =>
      localStorage.getItem('theme') ||
      (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light')
  )
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('theme', theme)
  }, [theme])
  useEffect(() => {
    const update = (e) => setUser(e.detail)
    window.addEventListener('session', update)
    refresh()
    return () => window.removeEventListener('session', update)
  }, [])
  return (
    <Auth.Provider
      value={{ user, theme, toggle: () => change(theme === 'dark' ? 'light' : 'dark') }}
    >
      <AppHeader />
      <main id="main" tabIndex="-1">
        <Routes>
          <Route path="/" element={<Navigate replace to="/matches/demo/live" />} />
          <Route path="/matches" element={<Matches />} />
          <Route path="/matches/:id" element={<Room />}>
            <Route index element={<Navigate to="live" replace />} />
            {tabs.map(([tab]) => (
              <Route path={tab} key={tab} element={null} />
            ))}
          </Route>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </Auth.Provider>
  )
}
