import { createRoot } from 'react-dom/client';
import '@fontsource/grenze-gotisch/latin-500.css';
import '@fontsource/grenze-gotisch/latin-600.css';
import '@fontsource/grenze/latin-400.css';
import '@fontsource/grenze/latin-500.css';
import '@fontsource/grenze/latin-500-italic.css';
import '@fontsource/grenze/latin-600.css';
import './ui/styles.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<App />);
