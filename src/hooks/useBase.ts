import { useLocation } from 'react-router';
import { isPhonePath } from '../domain/phone';

/** '/m' on the phone's pages, '' on the Mac's: the start of links from components both use. */
export const useBase = () => (isPhonePath(useLocation().pathname) ? '/m' : '');
