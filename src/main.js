import './fonts.js';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/timeline.css';
import { applyPaper } from './paper/fibre.js';
import { deckleAll } from './paper/deckle.js';
import { mountPlateFrame } from './ui/plate-frame.js';

// Bước 1: dựng khung giấy — vân giấy, mép xé, khung bản đồ.
applyPaper();
deckleAll();
mountPlateFrame(document.getElementById('plate'), document.getElementById('plate-frame'));

window.__lichsu = { ready: true };
