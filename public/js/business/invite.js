const root=document.querySelector('#business-invite'),token=location.pathname.split('/').pop();
const heading=document.createElement('h1'),detail=document.createElement('p'),form=document.createElement('form'),notice=document.createElement('p');
root.append(heading,detail,form,notice);
try{
 const r=await fetch('/api/v2/public/business-invites/'+encodeURIComponent(token),{credentials:'same-origin'}),d=await r.json();if(!r.ok)throw Error(d.error||'Invitation unavailable.');
 heading.textContent='Join your business team';detail.textContent=`${d.name} · ${d.title} · ${d.role}. Invitation sent to ${d.email}.`;
 const create=(label,type)=>{const wrap=document.createElement('label'),input=document.createElement('input');wrap.className='bw-field';wrap.textContent=label;input.type=type;input.required=true;input.minLength=8;input.autocomplete=type==='password'?'new-password':'off';wrap.append(input);form.append(wrap);return input;};
 const password=create('New password','password'),confirm=create('Confirm password','password'),submit=document.createElement('button');submit.className='bw-button';submit.textContent='Accept invitation';form.append(submit);
 notice.textContent='Already have an account with this email? Sign in first, then reopen this invitation.';
 form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{const response=await fetch(location.pathname,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:password.value,confirm:confirm.value})}),data=await response.json();if(!response.ok)throw Error(data.error||'Could not accept invitation.');location.assign(data.loginRequired?'/login?next=/business':'/business');}catch(error){notice.textContent=error.message;submit.disabled=false;}};
}catch(error){heading.textContent='Invitation unavailable';detail.textContent=error.message;}
