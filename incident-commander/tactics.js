// Fictional selectable map locations; these are game mechanics, not real incident tactics.
export const SIDES=[
 {id:'alpha',label:'Alpha',point:[-3.25,1.70,3.5],finding:'Front windows and entrance are visible; occupant location is unconfirmed.'},
 {id:'bravo',label:'Bravo',point:[4.35,-1.4,1.3],finding:'Exterior utility equipment and limited side access are visible.'},
 {id:'charlie',label:'Charlie',point:[0,-5.2,1.65],finding:'Rear yard is enclosed by a fence; rear access requires verification.'},
 {id:'delta',label:'Delta',point:[-5.2,-1.8,1.5],finding:'Adjacent residence is a potential exposure; conditions require reassessment.'}
];
export const POINTS=[
 {id:'attack-alpha',role:'Attack',label:'Alpha attack',short:'Attack · A',xyz:[-3,2.35,.12]},
 {id:'attack-bravo',role:'Attack',label:'Bravo attack',short:'Attack · B',xyz:[4.62,1.05,.12]},
 {id:'attack-charlie',role:'Attack',label:'Charlie attack',short:'Attack · C',xyz:[.9,-5.85,.12]},
 {id:'protect-west',role:'Exposure protection',label:'West exposure protection',short:'Protect W',xyz:[-9.3,-.4,.12]},
 {id:'protect-east',role:'Exposure protection',label:'East exposure protection',short:'Protect E',xyz:[7.45,-.4,.12]},
 {id:'search-charlie',role:'Search',label:'Charlie search',short:'Search · C',xyz:[-.9,-5.85,.12]},
 {id:'search-bravo',role:'Search',label:'Bravo search',short:'Search · B',xyz:[4.65,-.4,.12]},
 {id:'search-alpha',role:'Search',label:'Alpha search',short:'Search · A',xyz:[.8,2.15,.12]},
 {id:'water-hydrant',role:'Water supply',label:'Hydrant assignment',short:'Water',xyz:[-8.1,4.25,.12]},
 {id:'backup-alpha',role:'Backup',label:'Alpha backup',short:'Backup',xyz:[-1,3.15,.12]},
 {id:'exposure-delta',role:'Exposure check',label:'Delta exposure',short:'Exposure · D',xyz:[-6.6,-2,.12]},
 {id:'exposure-bravo',role:'Exposure check',label:'Bravo exposure',short:'Exposure · B',xyz:[5.8,-1.5,.12]},
 {id:'medical-area',role:'Medical care',label:'Medical collection area',short:'Medical',xyz:[6.1,4,.12]},
 {id:'rehab-area',role:'Rehab',label:'Rehab area',short:'Rehab',xyz:[8.3,5,.12]}
];
export const SPOTS=[
 {id:'front-west',label:'Front west',short:'F1',xy:[-7.9,6.05]},
 {id:'opposite-center',label:'Opposite center',short:'O1',xy:[2.3,10.5]},
 {id:'opposite-west',label:'Opposite west',short:'O2',xy:[-15,10.5]},
 {id:'front-east',label:'Front east',short:'F2',xy:[7.7,6.05]},
 {id:'west-outer',label:'West staging',short:'F3',xy:[-17,6.05]},
 {id:'east-outer',label:'East staging',short:'O3',xy:[12.9,10.5]},
 {id:'front-center',label:'Front center',short:'F4',xy:[-.8,6.05]}
];
export const DEFAULT_SPOTS={e1:'front-west',t1:'opposite-center',e2:'opposite-west',m1:'front-east'};
export const spotById=id=>SPOTS.find(p=>p.id===id);
export const pointById=id=>POINTS.find(p=>p.id===id);
export const defaultPoint=role=>POINTS.find(p=>p.role===role);
export function unitPosition(state,id){return spotById(state?.placements?.[id]||DEFAULT_SPOTS[id])?.xy}
export function occupied(state,id,spot){return Object.entries(state.placements||DEFAULT_SPOTS).some(([other,where])=>other!==id&&where===spot)}
export function availablePoints(roles){return POINTS.filter(p=>roles.includes(p.role))}
