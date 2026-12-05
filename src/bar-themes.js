export const barMaterials = {
  wood: ['#b57b51', '#78472f', '#653927'],
  trim: ['#694132', '#4b2c25', '#362320'],
  metal: ['#edc28a', '#bf8a4e', '#8e6036'],
  upholstery: ['#819175', '#5c745f', '#425246'],
  lamp: ['#ffe4a4', '#f5bb68', '#d38a41'],
  floor: ['#48302a', '#51352c', '#57392e', '#4d322b'],
  rearWall: ['#4c5149', '#373e36', '#292d29'],
  sideWall: ['#586457', '#414e44', '#29372f'],
  entryWall: ['#514a41', '#454139', '#373632'],
  bottles: ['#bd8981', '#8c625c', '#6b4543'],
};

function createTheme(id, background, glow, materials) {
  const colors = {};
  if (materials) {
    for (const [material, defaults] of Object.entries(barMaterials)) {
      defaults.forEach((color, index) => { colors[color] = materials[material][index]; });
    }
  }
  return { id, background, glow, colors };
}

export const barThemes = [
  createTheme('original', ['#252c2b', '#33211e'], '#ffd38e'),
  createTheme('izakaya', ['#302721', '#37221c'], '#ffcb88', {
    wood: ['#b98b56', '#835631', '#634329'],
    trim: ['#79573b', '#513725', '#3c291e'],
    metal: ['#e7b675', '#ac7640', '#82532d'],
    upholstery: ['#af5f4c', '#8d4639', '#633228'],
    lamp: ['#ffe4b2', '#ebad75', '#c77e52'],
    floor: ['#49352c', '#51392d', '#563d30', '#4d362b'],
    rearWall: ['#76654e', '#655441', '#493d32'],
    sideWall: ['#75624d', '#544638', '#432d26'],
    entryWall: ['#765e49', '#584235', '#453229'],
    bottles: ['#b9a481', '#938569', '#655941'],
  }),
  createTheme('speakeasy', ['#292629', '#30211e'], '#f4bd84', {
    wood: ['#996445', '#6b4230', '#503127'],
    trim: ['#634431', '#463026', '#32231f'],
    metal: ['#e8c184', '#ac814d', '#86613c'],
    upholstery: ['#91676a', '#704b51', '#563a40'],
    lamp: ['#ffe0ac', '#cf9e69', '#a87450'],
    floor: ['#403237', '#48363a', '#4e393c', '#433338'],
    rearWall: ['#514750', '#433945', '#322c36'],
    sideWall: ['#594a50', '#483b43', '#352d35'],
    entryWall: ['#5a4647', '#4b383c', '#362b32'],
    bottles: ['#bc927b', '#98705c', '#6e4d44'],
  }),
  createTheme('holiday', ['#28302a', '#382821'], '#ffcf8c', {
    wood: ['#ab7952', '#775239', '#5e3b29'],
    trim: ['#77503c', '#50352b', '#412c24'],
    metal: ['#efc785', '#bf904f', '#936039'],
    upholstery: ['#87886a', '#676c50', '#4d573e'],
    lamp: ['#ffe1a6', '#f4bc73', '#c6824e'],
    floor: ['#47372e', '#4b3a30', '#533d30', '#49382e'],
    rearWall: ['#5a5e4e', '#484f42', '#343d33'],
    sideWall: ['#5b6252', '#484f41', '#363f34'],
    entryWall: ['#625246', '#504436', '#3e362e'],
    bottles: ['#bd8875', '#935d52', '#6b433b'],
  }),
  createTheme('rooftop', ['#1c2939','#29313d'], '#f1cf96', {
    wood:['#aa8568','#766047','#564536'],trim:['#536575','#394958','#283744'],
    metal:['#e6c997','#b29468','#7f694c'],upholstery:['#7b9b9a','#567979','#3c595b'],
    lamp:['#fce9bf','#dec28a','#af915b'],floor:['#34434d','#3e4d57','#46535c','#394852'],
    rearWall:['#2d4359','#23374c','#1b2b40'],sideWall:['#485b6c','#354957','#263b4b'],
    entryWall:['#4e5d6a','#3b4a59','#2b3a49'],bottles:['#9aaeb7','#718d98','#4f6978'],
  }),
  // Retain the stored theme id when replacing the greenhouse concept.
  createTheme('greenhouse', ['#25223b','#382a48'], '#f8d99d', {
    wood:['#9e809f','#725777','#503d5b'],trim:['#655274','#463751','#30283c'],
    metal:['#f5d99b','#c4a765','#94783f'],upholstery:['#ad8db8','#806395','#59446c'],
    lamp:['#fff0ca','#edd093','#c3a46a'],floor:['#3b334a','#453b54','#51415d','#40364d'],
    rearWall:['#403453','#2e2645','#211d36'],sideWall:['#5c496b','#453652','#30273d'],
    entryWall:['#635070','#4a3957','#342a40'],bottles:['#c3a2b8','#94768e','#674e6a'],
  }),
  createTheme('aurora', ['#222c3c','#3b3447'], '#ffe0a2', {
    wood:['#b29a84','#877260','#645545'],trim:['#6f6a6e','#504c58','#343143'],
    metal:['#f3dba1','#c5af7f','#988466'],upholstery:['#b19ca5','#8b7488','#654f69'],
    lamp:['#fff0c6','#efce94','#bd9b6e'],floor:['#443d48','#4f4651','#5b4e58','#483f4a'],
    rearWall:['#405366','#2c3f51','#1d2e41'],sideWall:['#646174','#4b495f','#34364d'],
    entryWall:['#716776','#564e65','#3d3c53'],bottles:['#c1b7b1','#9e929c','#746d80'],
  }),
  createTheme('tropical', ['#452c37','#634035'], '#ffd5a2', {
    wood:['#c89472','#986a51','#704c3c'],trim:['#90604b','#644135','#452e2a'],
    metal:['#f8d69e','#ceac70','#9b7c50'],upholstery:['#c18c87','#96656a','#70494f'],
    lamp:['#fff0c9','#f5cd92','#cb9c63'],floor:['#594039','#63483e','#715044','#5d423b'],
    rearWall:['#a06d70','#7d505e','#573b4f'],sideWall:['#886b64','#6c504f','#4d3b44'],
    entryWall:['#8c6b5d','#694e48','#4c393b'],bottles:['#d2b18c','#a99171','#7d7059'],
  }),
  createTheme('sunset', ['#353243','#584047'], '#ffdaa0', {
    wood:['#b68b73','#8a6553','#634b40'],trim:['#73606a','#51434f','#352f3d'],
    metal:['#f4d3a0','#c6a374','#96784f'],upholstery:['#9ba2b3','#737f97','#505c76'],
    lamp:['#fff0c5','#f0ca90','#bd965f'],floor:['#453b45','#51424c','#5e4b54','#493d48'],
    rearWall:['#76687e','#554b66','#39374f'],sideWall:['#826c79','#635264','#473e53'],
    entryWall:['#887064','#665257','#493e4c'],bottles:['#ccad9f','#a18a8b','#766576'],
  }),
];

export function themeForBar(room,at=new Date()) {
  if (!room?.region || !room?.number) return barThemes[0];
  // Mix the whole room identity so nearby branches and regions do not form blocks of one theme.
  let hash = 2166136261;
  for (const char of `${room.region}:${room.number}`) {
    hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  hash ^= hash >>> 16;
  const christmasCampaign=+at>=Date.parse('2026-11-30T15:00:00Z')&&+at<Date.parse('2026-12-31T15:00:00Z');
  const pool=christmasCampaign?[...barThemes,barThemes[3],barThemes[3]]:barThemes;
  return pool[(hash >>> 0) % pool.length];
}
