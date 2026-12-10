import {Fault} from "./store.mjs";
/** Adapts verified host authorization, never browser claims or role headers. */
export function metaContributorAuthBridge(host){
  for(const name of["authenticate","verifyStepUp","userExists"])if(typeof host[name]!=="function")throw new Error(`Provide the host's verified ${name} implementation.`);
  return {
    async authenticate(req){
      const principal=await host.authenticate(req);
      if(!principal)return null;
      if(typeof principal.id!=="string"||!principal.id||typeof principal.sessionKey!=="string"||!Number.isFinite(principal.expiresAt)||typeof principal.role!=="string")throw new Fault(503,"Host authorization bridge returned an invalid principal.");
      return principal;
    },
    verifyStepUp:(user,password)=>host.verifyStepUp(user,password),
    userExists:id=>host.userExists(id),close:()=>host.close?.()
  };
}
/** Reuse existing Meta Contributor / CV / exam handlers behind this boundary. */
export function toolBridge({handlers,authorizeResource}){
  return async function executeTool({user,tool,input,jobId,signal}){
    const handler=handlers[tool];if(typeof handler!=="function")throw new Fault(503,"This existing tool has not been attached.");
    const resource=tool==="cv_review"?input.documentId:tool==="exam_sprint"?input.courseId:null;
    if(tool!=="business_kit"&&tool!=="grant_studio"){
      if(typeof resource!=="string"||resource.length>100||!resource)throw new Fault(400,"Provide an existing owned document/course ID.");
      if(typeof authorizeResource!=="function"||!await authorizeResource({userId:user.id,tool,resourceId:resource}))throw new Fault(404,"Document or course unavailable to this account.");
    }
    // The handler owns format/size validation, file access, AI budgets, and output
    // document ownership. No URL fetching, arbitrary file paths or provider keys.
    return handler({userId:user.id,input,idempotencyKey:jobId,signal});
  };
}
