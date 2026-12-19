// Styles
import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'

// Vuetify
import { createVuetify } from 'vuetify'

// Light theme only - no dark mode.
export default createVuetify({
  theme: {
    defaultTheme: 'light',
    themes: { light: {} },
  },
})
