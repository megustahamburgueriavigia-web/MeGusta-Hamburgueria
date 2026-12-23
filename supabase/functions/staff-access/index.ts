import { createClient } from 'npm:@supabase/supabase-js@2.120.1'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
}
const reply = (status: number, message: string) => Response.json({message}, {status, headers})
const invalid = () => reply(400, 'Confira os dados, o login disponível e a senha.')
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, {headers})
  if (req.method !== 'POST') return reply(405, 'Método inválido')
  const token = req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1]
  if (!token) return reply(401, 'Sessão necessária')
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      {auth: {persistSession:false, autoRefreshToken:false}})
    const {data:{user:caller}, error} = await db.auth.getUser(token)
    if (error || caller?.app_metadata.megusta_role !== 'master') return reply(403, 'Apenas o administrador')
    const {action,id,username,name,phone='',role,password=''} = await req.json()
    const admin = db.auth.admin
    if (action === 'edit' || action === 'delete') {
      if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id) || id === caller.id) return invalid()
      const {data:{user}} = await admin.getUserById(id)
      if (!user?.app_metadata.megusta_staff || user.app_metadata.megusta_role) return invalid()
      if (action === 'delete') {
        const {error} = await admin.deleteUser(id)
        if (error) return invalid()
        return reply(200,'Acesso removido')
      }
      if (user.email !== username+'@staff.megusta.invalid') return invalid()
    } else if (action !== 'create') return invalid()
    if (typeof username !== 'string' || !/^[a-z0-9][a-z0-9_-]{2,31}$/.test(username) ||
        username === 'megusta' || !['balcao','entregador','cozinha'].includes(role) ||
        typeof name !== 'string' || !name.trim() || name.length > 100 ||
        typeof phone !== 'string' || phone.length > 30 || typeof password !== 'string' ||
        ((action === 'create' || password) && (password.length < 10 || new TextEncoder().encode(password).length > 72))) return invalid()
    const profile = {name:name.trim(), username, phone, role}
    if (action === 'create') {
      const {data:{user}, error} = await admin.createUser({email:username+'@staff.megusta.invalid',
        password, email_confirm:true, app_metadata:{megusta_staff:true}})
      if (error || !user) return invalid()
      const result = await db.from('app_users').insert({...profile,id:user.id})
      if (result.error) {
        await admin.deleteUser(user.id)
        return invalid()
      }
    } else {
      if (password && (await admin.updateUserById(id,{password})).error) return invalid()
      const result = await db.from('app_users').update(profile).eq('id',id).select('id').single()
      if (result.error) return reply(409,'Perfil não atualizado. Confira se a senha mudou.')
    }
    return reply(200,'Acesso salvo')
  } catch {
    return reply(500,'Não foi possível concluir a operação.')
  }
})
