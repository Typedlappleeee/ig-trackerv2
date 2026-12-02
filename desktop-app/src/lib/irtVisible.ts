// iRemoTech reste MONTÉ quand on va dans un autre espace (Banque, Studio, GeeLark…) : une automatisation lancée sur ce PC
// continue, sa sélection et son journal sont gardés. Tant qu'il est caché, ses éléments posés par-dessus la page (barre de
// lancement flottante, fiche compte) ne doivent pas s'afficher : ils lisent ce contexte.
import { createContext, useContext } from 'react'
export const IrtVisible = createContext(true)
export const useIrtVisible = () => useContext(IrtVisible)
