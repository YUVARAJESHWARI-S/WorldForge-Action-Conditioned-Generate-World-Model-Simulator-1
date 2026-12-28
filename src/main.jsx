import { createRoot } from 'react-dom/client'
import '@fontsource-variable/saira'
import './shaders/global.js'
import './style.css'
import { App } from './App.jsx'

createRoot(document.getElementById('root')).render(<App />)
