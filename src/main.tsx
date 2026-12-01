import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { EquivalenceChecker } from './components/EquivalenceChecker'
import './styles.css'

createRoot(document.getElementById('root')!).render(<StrictMode><EquivalenceChecker /></StrictMode>)
