// Trusted synthetic reference. Only the result and probe ID enter grade.
const cases={
 stock:[[2,3,7,1,5,8,0],[24,36,84,12,60,96,0]],
 desk:[[1,4,9,0,6,7,10],['blue','blue','red','blue','red','red','red']],
 clock:[[0,720,1390,300,600,1200,1439],[330,1050,280,630,930,90,329]]
}
export const input=(kind,i)=>cases[kind][0][i]
export const grade=(kind,i,out)=>out===cases[kind][1][i]
