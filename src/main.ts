import './styles.css';
import { HorizonGameApp } from './app/gameApp';

const appRoot = document.getElementById('app');
if (!appRoot) {
  throw new Error('Missing #app root container');
}

new HorizonGameApp(appRoot);
