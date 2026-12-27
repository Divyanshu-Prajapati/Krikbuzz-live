import { start } from '../../cricket/innings.js'
const team = (id, name, lineup) => ({
  id,
  name,
  players: lineup.split(',').map((name, i) => ({ id: id + i, name })),
})
export const teams = [
  team(
    'MUM',
    'Mumbai Tigers',
    'Arjun Rao,Kabir Shah,Dev Malhotra,Ishaan Roy,Rohan Shetty,Aman Patel,Yash Desai,Adil Noor,Harsh Joshi,Neil Bhat,Vir Ajit'
  ),
  team(
    'DEL',
    'Delhi Falcons',
    'Ravi Gill,Karan Dev,Amar Rana,Zain Ali,Vijay Sen,Nikhil Dutt,Sahil Khan,Raj Mehta,Tej Kapoor,Aditya Das,Rishi Sharma'
  ),
]
export async function seed(c, id = 'demo') {
  for (const t of teams) {
    await c.query('INSERT INTO teams VALUES($1,$2) ON CONFLICT DO NOTHING', [t.id, t.name])
    for (const [i, p] of t.players.entries())
      await c.query('INSERT INTO players VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING', [
        p.id,
        t.id,
        p.name,
        i,
      ])
  }
  await c.query(
    'INSERT INTO matches(id,home,away,state) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',
    [id, teams[0].id, teams[1].id, start(teams)]
  )
  await c.query('INSERT INTO games(match_id,game_no) VALUES($1,1) ON CONFLICT DO NOTHING', [id])
}
