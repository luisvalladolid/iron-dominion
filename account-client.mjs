/* Sign-in, member list and history sync for the training page. */
import { signup, login, logout, getUser, handleAuthCallback } from 'https://esm.sh/@netlify/identity';


const sharedKey='iron_dominion_training_v1', historyOwnerKey='iron_dominion_history_owner_v1';
const $=id=>document.getElementById(id);
const accountsAvailableHere=location.protocol==='https:';
let account=null, lastSnapshot='';
const message=text=>$('account-message').textContent=text;
function localState(){try{return JSON.parse(localStorage.getItem(sharedKey)||'{}')}catch{return {}}}
function writeState(value){localStorage.setItem(sharedKey,JSON.stringify(value))}
function currentHistoryOwner(){return localStorage.getItem(historyOwnerKey)||''}
function ensureCloudIds(history){let changed=false;for(const entry of history){if(!entry.cloudId){entry.cloudId=crypto.randomUUID();changed=true}}return changed}
function uniqueHistory(entries){const seen=new Set();return entries.filter(entry=>{if(!entry||typeof entry!=='object')return false;const key=`${entry.date||''}|${entry.day||''}|${entry.ms||''}|${entry.completed||''}|${entry.total||''}`;if(seen.has(key))return false;seen.add(key);return true})}
function updateAccountUI(){const active=!!account;const name=account?.user_metadata?.full_name||account?.email;$('account-state').textContent=active?`Signed in as ${name}`:'History is stored on this device';$('account-open').hidden=active;$('account-logout').hidden=!active;$('dashboard-link').hidden=!active}
async function syncHistory(){
  if(!account)return;
  const state=localState(), owner=currentHistoryOwner(),
    // Workouts logged before the first sign-in have no owner yet, so they join this account.
    history=(owner===account.id||!owner)&&Array.isArray(state.history)?state.history:[];
  if(ensureCloudIds(history)){state.history=history;writeState(state)}
  const remote=await fetch('/api/workouts',{credentials:'include'});
  if(!remote.ok)throw new Error('Could not load cloud history.');
  const {history:serverHistory=[]}=await remote.json();
  const parsedServerHistory=serverHistory.map(item=>typeof item==='string'?JSON.parse(item):item);
  const live=localState(), added=(live.history||[]).filter(e=>!state.history?.some(o=>o.cloudId===e.cloudId)&&(owner===account.id||!owner));
  const merged=uniqueHistory([...parsedServerHistory,...history,...added]).sort((a,b)=>String(b.createdAt||b.date||'').localeCompare(String(a.createdAt||a.date||'')));
  ensureCloudIds(merged);live.history=merged;writeState(live);
  localStorage.setItem(historyOwnerKey,account.id);
  const saveResponse=await fetch('/api/workouts',{method:'PUT',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({history:merged,replace:true,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone})});
  if(!saveResponse.ok)throw new Error('Could not save cloud history.');
  lastSnapshot=JSON.stringify(merged);
  window.dispatchEvent(new Event('iron-dominion-history-synced'));
  $('account-dialog').close();
}
async function refreshMembers(){const button=$('members-open');button.hidden=true;if(!account)return;try{const response=await fetch('/api/members',{credentials:'include'});if(response.ok)button.hidden=false}catch{}}
async function showMembers(){const list=$('members-list');list.innerHTML='<p class="muted sm">Loading members…</p>';$('members-dialog').showModal();try{const response=await fetch('/api/members',{credentials:'include'});if(!response.ok)throw new Error('Member access is restricted.');const {members=[]}=await response.json();list.replaceChildren();if(!members.length){list.innerHTML='<p class="muted sm">No confirmed members yet.</p>';return}const table=document.createElement('table');table.innerHTML='<thead><tr><th>Name</th><th>Email</th><th>Joined</th></tr></thead>';const body=document.createElement('tbody');members.forEach(member=>{const row=document.createElement('tr');[member.name||'—',member.email,new Date(member.joinedAt).toLocaleDateString()].forEach(value=>{const cell=document.createElement('td');cell.textContent=value;row.appendChild(cell)});body.appendChild(row)});table.appendChild(body);list.appendChild(table)}catch(error){list.innerHTML='<p class="muted sm">'+(error.message||'Could not load members.')+'</p>'}}
async function syncProfileToAirtable(){try{const profileSync=await fetch('/api/account-profile',{method:'POST',credentials:'include'});if(!profileSync.ok)console.warn('Profile sync is not available yet.');return profileSync.ok}catch(error){console.warn('Profile sync is not available yet.',error);return false}}
async function refreshAccount(){
  if(!accountsAvailableHere){message('Accounts work on the live site: https://agila-strength.netlify.app');updateAccountUI();return}
  try{await handleAuthCallback()}catch(error){message(error.message||'Account link could not be completed.')}
  try{account=await getUser()}catch{account=null;message('Accounts will be available after Netlify Identity is enabled.')}updateAccountUI();if(account){try{await syncProfileToAirtable();await syncHistory();await refreshMembers()}catch(error){message(error.message||'Signed in, but cloud sync is not ready yet.')}}
}
$('account-open').onclick=()=>$('account-dialog').showModal();
$('account-close').onclick=()=>$('account-dialog').close();
$('account-login').onclick=async()=>{if(!accountsAvailableHere){message('Please open https://agila-strength.netlify.app to sign in.');return}message('Signing in…');try{await login($('account-email').value,$('account-password').value);account=await getUser();await syncProfileToAirtable();await syncHistory();await refreshMembers()}catch(error){message(error.message||'Sign-in failed.')}};
$('account-signup').onclick=async()=>{if(!accountsAvailableHere){message('Please open https://agila-strength.netlify.app to create an account.');return}const name=$('account-name').value.trim();if(!name){message('Please enter your name.');return}message('Creating account…');try{await signup($('account-email').value,$('account-password').value,{full_name:name});message('Check your email to confirm your account, then sign in.')}catch(error){message(error.message||'Account creation failed.')}};
$('members-open').onclick=showMembers;$('members-close').onclick=()=>$('members-dialog').close();
$('account-logout').onclick=async()=>{await logout();account=null;localStorage.removeItem(sharedKey);localStorage.removeItem(historyOwnerKey);updateAccountUI();location.reload()};
window.addEventListener('iron-dominion-workout-completed',()=>syncHistory().catch(error=>console.warn('Could not sync completed workout',error)));
setInterval(async()=>{if(!account||currentHistoryOwner()!==account.id)return;const history=localState().history||[],snapshot=JSON.stringify(history);if(snapshot!==lastSnapshot){try{await fetch('/api/workouts',{method:'PUT',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({history,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone})});lastSnapshot=snapshot}catch{}}},10000);
refreshAccount();
