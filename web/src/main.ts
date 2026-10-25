import './style.css';
import { createGlobeScene } from './scene/globeScene';

const container = document.querySelector<HTMLElement>('#app');
if (!container) {
  throw new Error('Missing #app element');
}

createGlobeScene(container)
  .then(() => container.classList.add('ready'))
  .catch((error: unknown) => {
    console.error(error);
    const message = document.createElement('div');
    message.className = 'fatal-error';
    // textContent y no innerHTML: el texto de un error nunca debe interpretarse como HTML.
    message.textContent = 'No se pudo iniciar el globo 3D. ¿Tu navegador tiene WebGL activado?';
    container.appendChild(message);
  });
