import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3.23.8'

// Admin > Users > Add user: creates a confirmed account, fills its profile and gives it the buyer role.
const BodySchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(8).max(200),
  full_name: z.string().trim().max(200).optional().default(''),
  company_name: z.string().trim().max(200).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  buyer_type: z.enum(['shop', 'retail']).default('retail'),
})

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: authData } = token ? await admin.auth.getUser(token) : { data: { user: null } }
    if (!authData.user) return json({ success: false, error: 'Unauthorized' }, 401)
    const { data: role } = await admin.from('user_roles').select('role').eq('user_id', authData.user.id).eq('role', 'admin').maybeSingle()
    if (!role) return json({ success: false, error: 'Administrator access required' }, 403)

    const parsed = BodySchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return json({ success: false, error: 'Valid email and a password of at least 8 characters are required' }, 400)
    const body = parsed.data

    const { data: created, error } = await admin.auth.admin.createUser({
      email: body.email,
      password: body.password,
      email_confirm: true,
      user_metadata: { full_name: body.full_name },
    })
    if (error || !created.user) return json({ success: false, error: error?.message ?? 'Could not create user' }, 400)

    const userId = created.user.id
    await admin.from('profiles').update({
      full_name: body.full_name || null,
      company_name: body.company_name || null,
      phone: body.phone || null,
      onboarding_completed: true,
    }).eq('user_id', userId)
    await admin.from('user_roles').insert({ user_id: userId, role: body.buyer_type })

    return json({ success: true, user_id: userId })
  } catch (error) {
    return json({ success: false, error: error instanceof Error ? error.message : 'Could not create user' }, 500)
  }
})
