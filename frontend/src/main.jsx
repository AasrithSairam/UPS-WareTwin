import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { Ambient, initFx } from './glass.jsx'
import './refine.css'
import './theme.css'
import './polish.css'
import './motion.css'

createRoot(document.getElementById('root')).render(<><Ambient /><App /></>)
initFx()
