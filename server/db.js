require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) throw new Error('Configuration Supabase manquante (.env)');
const sb = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

const run = async q => { const { data, error } = await q; if (error) throw error; return data; };
const PUB = 'id,username,avatar,status';
const MSG = 'id,sender_id,receiver_id,content,created_at,sender:users!sender_id(username,avatar)';
const users = () => sb.from('users'), links = () => sb.from('friendships'), msgs = () => sb.from('messages');
// les identifiants sont vérifiés avant d'entrer dans un filtre
const isId = s => /^[0-9a-f-]{36}$/i.test(s);
const pair = (a, b) => {
  if (!isId(a) || !isId(b)) throw new Error('Identifiant invalide');
  return `and(sender_id.eq.${a},receiver_id.eq.${b}),and(sender_id.eq.${b},receiver_id.eq.${a})`;
};
const fmt = ({ sender, ...m }) => ({ ...m, created_at: Math.floor(Date.parse(m.created_at) / 1000),
  sender_name: sender.username, sender_avatar: sender.avatar });

const getMessages = async (a, b, n = 100) =>
  (await run(msgs().select(MSG).or(pair(a, b)).order('created_at', { ascending: false }).limit(n))).reverse().map(fmt);

module.exports = {
  getMessages,
  getUserById: id => run(users().select(PUB).eq('id', id).maybeSingle()),
  getUserByUsername: name => run(users().select('*').eq('username', name).maybeSingle()),
  createUser: (username, password, avatar) => run(users().insert({ username, password, avatar }).select(PUB).single()),
  searchUsers: (q, me) => run(users().select(PUB).ilike('username', `%${q}%`).neq('id', me).limit(10)),
  setStatus: (id, status) => run(users().update({ status }).eq('id', id)),
  async getRelations(me) {
    const rows = await run(links().select(`sender_id,status,sender:users!sender_id(${PUB}),receiver:users!receiver_id(${PUB})`)
      .or(`sender_id.eq.${me},receiver_id.eq.${me}`));
    const friends = await Promise.all(rows.filter(r => r.status === 'accepted').map(async r => {
      const u = r.sender_id === me ? r.receiver : r.sender;
      const [last] = await getMessages(me, u.id, 1);
      return { ...u, friendship_status: 'accepted', preview: last?.content, last_at: last?.created_at };
    }));
    friends.sort((a, b) => (b.last_at || 0) - (a.last_at || 0));
    const pending = rows.filter(r => r.status === 'pending' && r.sender_id !== me)
      .map(r => ({ sender_id: r.sender_id, username: r.sender.username, avatar: r.sender.avatar }));
    return { friends, pending };
  },
  areFriends: async (a, b) => (await run(links().select('id').eq('status', 'accepted').or(pair(a, b)))).length > 0,
  addFriend: (sender_id, receiver_id) => run(links().insert({ sender_id, receiver_id })),
  acceptFriend: (from, me) => run(links().update({ status: 'accepted' })
    .match({ sender_id: from, receiver_id: me, status: 'pending' }).select()),
  removeFriend: (a, b) => run(links().delete().or(pair(a, b))),
  addMessage: async (sender_id, receiver_id, content) =>
    fmt(await run(msgs().insert({ sender_id, receiver_id, content }).select(MSG).single())),
  deleteMessage: (id, me) => run(msgs().delete().match({ id, sender_id: me }).select('receiver_id').maybeSingle()),
};
