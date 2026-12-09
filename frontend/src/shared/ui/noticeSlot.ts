import { createContext } from 'react'

/** The app shell's notice area below the header (#441); page notices render into it when it is present. */
export const NoticeSlot = createContext<HTMLElement | null>(null)
