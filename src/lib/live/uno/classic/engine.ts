import { createUnoEngine } from '../core/engine';
import { classicUnoRules } from './rules';

export const unoClassicEngine = createUnoEngine(classicUnoRules);
