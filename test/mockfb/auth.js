const A={currentUser:null};export function getAuth(){return A}
export class GoogleAuthProvider{setCustomParameters(){}}
export async function getRedirectResult(){return null}
let CB=null;export function onAuthStateChanged(a,cb){CB=cb;const q=new URLSearchParams(location.search),uid=q.get('uid');setTimeout(()=>{A.currentUser=uid?{uid,email:q.get('email')||uid+'@usd224.com',emailVerified:true}:null;cb(A.currentUser)},20)}
export async function signInWithPopup(){} export async function signInWithRedirect(){} export async function signOut(){window.__signedOut=1;A.currentUser=null;setTimeout(()=>CB&&CB(null),10)}
