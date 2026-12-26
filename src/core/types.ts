export interface Theme {
  id: string
  name: string
  accent: string
  bg: string
  ink: string
  font: 'serif' | 'sans'
  heading: 'rule' | 'side' | 'center' | 'number' | 'fill' | 'underline' | 'plain' | 'dot'
}
export interface StyleSettings {
  themeId: string
  accent: string
  fontSize: number
  lineHeight: number
  letterSpacing: number
  paragraphGap: number
  margin: number
  radius: number
  font: 'theme' | 'serif' | 'sans'
}
export interface Draft {
  id: string
  title: string
  html: string
  settings: StyleSettings
  updated: number
}
