import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/newsreader';
import '@fontsource-variable/newsreader/wght-italic.css';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource/jetbrains-mono/400.css';
import Landing from './Landing';
import Workbench from './Workbench';
import './style.css';

function App() {
  const [theme, setTheme] = useState(
    document.documentElement.dataset.theme || 'light',
  );
  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('slideforge-theme', next);
    setTheme(next);
  }
  return location.pathname.startsWith('/app') ? (
    <Workbench theme={theme} toggle={toggle} />
  ) : (
    <Landing theme={theme} toggle={toggle} />
  );
}
createRoot(document.getElementById('root')!).render(<App />);
