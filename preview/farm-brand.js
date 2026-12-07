function unitMark(unit){const marks={BSF:'bsf',Poultry:'poultry',Agriculture:'agriculture',Fishery:'fishery'};return Object.hasOwn(marks,unit)?'<span class="brandmark unitbrand '+marks[unit]+'" role="img" aria-label="2LF '+(unit==='Fishery'?'Aqua':unit)+'"></span>':'<strong>'+safe(unit)+'</strong>'}
function unitTiles(units,clickable){return '<div class="unitstrip">'+units.map(unit=>{const label={BSF:'Black Soldier Fly',Fishery:'Fishery · Aqua',Store:'Shared operations',Piggery:'Livestock records'}[unit]||unit;const body=unitMark(unit)+'<small>'+safe(label)+'</small>';return clickable?'<button class="tile" data-farm-unit="'+safe(unit)+'">'+body+'</button>':'<div class="tile">'+body+'</div>'}).join('')+'</div>'}
function farmFocus(){return '<section class="hero"><div><span class="eyebrow">CURRENT FARM FOCUS</span><h2>Black Soldier Fly</h2></div><div class="focusmark">'+unitMark('BSF')+'</div></section>'}

function farmIcon(key){
 const paths={
  overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  bsf:'M5 20Q4 6 21 3Q22 18 8 18 M3 22L16 9',
  poultry:'M19 15c0 4-3 6-7 6s-7-2-7-6S9 3 12 3s7 8 7 12z',
  ledger:'M4 4h16v16H4z M8 8h8 M8 12h8 M8 16h5',
  operations:'M3 7l9-4 9 4-9 5z M3 7v10l9 5 9-5V7 M12 12v10',
  reports:'M3 3v18h18 M7 17v-5 M12 17V8 M17 17V5',
  team:'M15 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M4 21v-2a8 8 0 0 1 16 0v2',
  history:'M4 10a8 8 0 1 1 1 8 M3 4v6h6 M12 7v6l4 2',
  entry:'M4 20l4-1L20 7l-3-3L5 16z'
 };
 return '<svg class="nav-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>';
}
