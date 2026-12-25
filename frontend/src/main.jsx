import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { wakeBackend } from './utils/api.js'

// Start waking the (free-tier, sleepy) backend as soon as the site
// loads, so it is ready by the time the user asks the AI anything.
wakeBackend()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
