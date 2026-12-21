import { z } from 'zod'

// No code generation in zod: the Content-Security-Policy forbids eval, and even zod's probe for it
// is reported as a violation. Validation is the same, only without the generated fast path.
z.config({ jitless: true })
