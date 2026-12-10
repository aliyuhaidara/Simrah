PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS v2_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS v2_products(
 id TEXT PRIMARY KEY,name TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('outcome','subscription')),
 price_kobo INTEGER NOT NULL CHECK(typeof(price_kobo)='integer' AND price_kobo BETWEEN 1 AND 9000000000000),
 currency TEXT NOT NULL DEFAULT 'NGN' CHECK(currency='NGN'),features TEXT NOT NULL,
 duration_days INTEGER NOT NULL CHECK(duration_days BETWEEN 1 AND 366),active INTEGER NOT NULL CHECK(active IN(0,1)),
 version INTEGER NOT NULL DEFAULT 1,updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS v2_sessions(session_key TEXT PRIMARY KEY,user_id TEXT NOT NULL,csrf TEXT NOT NULL,step_up_at INTEGER NOT NULL DEFAULT 0,expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS v2_rate(bucket TEXT PRIMARY KEY,count INTEGER NOT NULL,until_ms INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS v2_audit(id INTEGER PRIMARY KEY,actor TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,reason TEXT NOT NULL,details TEXT NOT NULL,at INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS v2_audit_no_update BEFORE UPDATE ON v2_audit BEGIN SELECT RAISE(ABORT,'Audit is append-only'); END;
CREATE TRIGGER IF NOT EXISTS v2_audit_no_delete BEFORE DELETE ON v2_audit BEGIN SELECT RAISE(ABORT,'Audit is append-only'); END;
CREATE TABLE IF NOT EXISTS v2_quotes(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,customer TEXT NOT NULL,lines TEXT NOT NULL,total_kobo INTEGER NOT NULL CHECK(typeof(total_kobo)='integer' AND total_kobo BETWEEN 1 AND 9000000000000),currency TEXT NOT NULL CHECK(currency='NGN'),created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS v2_invoices(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,quote_id TEXT NOT NULL UNIQUE REFERENCES v2_quotes(id),customer TEXT NOT NULL,lines TEXT NOT NULL,total_kobo INTEGER NOT NULL CHECK(typeof(total_kobo)='integer' AND total_kobo BETWEEN 1 AND 9000000000000),currency TEXT NOT NULL CHECK(currency='NGN'),created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS v2_cash_entries(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,invoice_id TEXT REFERENCES v2_invoices(id),amount_kobo INTEGER NOT NULL CHECK(typeof(amount_kobo)='integer' AND amount_kobo BETWEEN 1 AND 9000000000000),direction TEXT NOT NULL CHECK(direction IN('in','out')),kind TEXT NOT NULL CHECK(kind IN('payment','cash','adjustment')),note TEXT NOT NULL,actor TEXT NOT NULL,created_at INTEGER NOT NULL,CHECK(invoice_id IS NULL OR (direction='in' AND kind='payment')));
CREATE INDEX IF NOT EXISTS v2_cash_owner ON v2_cash_entries(user_id,created_at);
CREATE INDEX IF NOT EXISTS v2_cash_invoice ON v2_cash_entries(invoice_id);
CREATE TRIGGER IF NOT EXISTS v2_cash_no_update BEFORE UPDATE ON v2_cash_entries BEGIN SELECT RAISE(ABORT,'Cashbook is append-only'); END;
CREATE TRIGGER IF NOT EXISTS v2_cash_no_delete BEFORE DELETE ON v2_cash_entries BEGIN SELECT RAISE(ABORT,'Cashbook is append-only'); END;
CREATE TABLE IF NOT EXISTS v2_operations(user_id TEXT NOT NULL,op_id TEXT NOT NULL,digest TEXT NOT NULL,result TEXT NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(user_id,op_id));
CREATE TABLE IF NOT EXISTS v2_progress(user_id TEXT NOT NULL,resource TEXT NOT NULL,percent INTEGER NOT NULL CHECK(percent BETWEEN 0 AND 100),version INTEGER NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(user_id,resource));
CREATE TABLE IF NOT EXISTS v2_project_drafts(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,title TEXT NOT NULL,input_json TEXT NOT NULL,result_json TEXT NOT NULL,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS v2_project_drafts_owner ON v2_project_drafts(user_id,updated_at DESC);
CREATE TABLE IF NOT EXISTS v2_orders(id TEXT PRIMARY KEY,reference TEXT NOT NULL UNIQUE,user_id TEXT NOT NULL,email TEXT NOT NULL,product_id TEXT NOT NULL,product_version INTEGER NOT NULL,kind TEXT NOT NULL,features TEXT NOT NULL,duration_days INTEGER NOT NULL,amount_kobo INTEGER NOT NULL,currency TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN('pending','paid','failed','refunded')),checkout_url TEXT,created_at INTEGER NOT NULL,paid_at INTEGER);
CREATE TABLE IF NOT EXISTS v2_grants(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,feature TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('outcome','subscription')),remaining INTEGER NOT NULL CHECK(remaining>=0),expires_at INTEGER NOT NULL,revoked INTEGER NOT NULL DEFAULT 0,source TEXT NOT NULL,source_key TEXT NOT NULL,created_at INTEGER NOT NULL,UNIQUE(source_key,feature));
CREATE INDEX IF NOT EXISTS v2_grants_owner ON v2_grants(user_id,feature,expires_at);
CREATE TABLE IF NOT EXISTS v2_bypass(id TEXT PRIMARY KEY,token_hash TEXT NOT NULL UNIQUE,user_id TEXT NOT NULL,feature TEXT NOT NULL,environment TEXT NOT NULL,expires_at INTEGER NOT NULL,revoked INTEGER NOT NULL DEFAULT 0,used_at INTEGER,created_by TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS v2_jobs(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,op_id TEXT NOT NULL,feature TEXT NOT NULL,digest TEXT NOT NULL,grant_id TEXT REFERENCES v2_grants(id),state TEXT NOT NULL CHECK(state IN('reserved','completed','failed')),result TEXT,error TEXT,lease_until INTEGER NOT NULL,created_at INTEGER NOT NULL,UNIQUE(user_id,op_id));
CREATE TABLE IF NOT EXISTS v2_webhook_jobs(reference TEXT PRIMARY KEY,attempts INTEGER NOT NULL DEFAULT 0,next_at INTEGER NOT NULL,state TEXT NOT NULL CHECK(state IN('pending','done','blocked')),last_error TEXT,created_at INTEGER NOT NULL,revoke_requested INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS v2_webhook_logs(id INTEGER PRIMARY KEY,request_id TEXT NOT NULL,accepted INTEGER NOT NULL,upstream_status INTEGER NOT NULL,payload TEXT NOT NULL,at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS v2_business_trials(user_id TEXT PRIMARY KEY,starts_at INTEGER NOT NULL,ends_at INTEGER NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS v2_business_features(user_id TEXT NOT NULL,feature TEXT NOT NULL,enabled INTEGER NOT NULL CHECK(enabled IN(0,1)),updated_by TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(user_id,feature));

CREATE TABLE IF NOT EXISTS v2_business_customers(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,name TEXT NOT NULL,phone TEXT NOT NULL DEFAULT '',notes TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS v2_business_customers_owner ON v2_business_customers(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS v2_business_inventory(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,name TEXT NOT NULL,sku TEXT NOT NULL DEFAULT '',quantity INTEGER NOT NULL CHECK(typeof(quantity)='integer' AND quantity>=0),unit_price_kobo INTEGER NOT NULL CHECK(typeof(unit_price_kobo)='integer' AND unit_price_kobo>=0),created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS v2_business_inventory_owner ON v2_business_inventory(user_id,name);

CREATE TABLE IF NOT EXISTS v2_bank_uploads(
 id TEXT PRIMARY KEY,user_id TEXT NOT NULL,account_name TEXT NOT NULL,file_name TEXT NOT NULL,
 digest TEXT NOT NULL,period_start TEXT NOT NULL,period_end TEXT NOT NULL,transaction_count INTEGER NOT NULL,
 imported_at INTEGER NOT NULL,UNIQUE(user_id,digest));
CREATE INDEX IF NOT EXISTS v2_bank_uploads_owner ON v2_bank_uploads(user_id,imported_at DESC);
CREATE TABLE IF NOT EXISTS v2_bank_transactions(
 id TEXT PRIMARY KEY,user_id TEXT NOT NULL,upload_id TEXT NOT NULL REFERENCES v2_bank_uploads(id),
 row_number INTEGER NOT NULL,transaction_date TEXT NOT NULL,description TEXT NOT NULL,
 amount_kobo INTEGER NOT NULL CHECK(typeof(amount_kobo)='integer' AND amount_kobo>0),
 direction TEXT NOT NULL CHECK(direction IN('in','out')),balance_kobo INTEGER,
 matched_cash_id TEXT,match_status TEXT NOT NULL DEFAULT 'unmatched' CHECK(match_status IN('matched','unmatched')),
 UNIQUE(upload_id,row_number));
CREATE INDEX IF NOT EXISTS v2_bank_tx_owner ON v2_bank_transactions(user_id,transaction_date);
CREATE TABLE IF NOT EXISTS v2_business_ai_calls(
 id TEXT PRIMARY KEY,user_id TEXT NOT NULL,provider TEXT NOT NULL,model TEXT NOT NULL,purpose TEXT NOT NULL,
 input_tokens INTEGER NOT NULL DEFAULT 0,output_tokens INTEGER NOT NULL DEFAULT 0,cost_usd REAL NOT NULL DEFAULT 0,
 cost_ngn REAL NOT NULL DEFAULT 0,status TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS v2_business_ai_calls_period ON v2_business_ai_calls(created_at,status);
CREATE TABLE IF NOT EXISTS v2_business_media_jobs(
 id TEXT PRIMARY KEY,user_id TEXT NOT NULL,provider_request_id TEXT NOT NULL DEFAULT '',
 status_url TEXT NOT NULL DEFAULT '',response_url TEXT NOT NULL DEFAULT '',
 state TEXT NOT NULL CHECK(state IN('submitting','queued','complete','failed')),
 model TEXT NOT NULL,cost_usd REAL NOT NULL,cost_ngn REAL NOT NULL,
 media_url TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS v2_business_media_jobs_owner ON v2_business_media_jobs(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS v2_business_ai_payments(
 id TEXT PRIMARY KEY,provider TEXT NOT NULL,amount_kobo INTEGER NOT NULL CHECK(typeof(amount_kobo)='integer' AND amount_kobo>0),
 paid_at INTEGER NOT NULL,reference TEXT NOT NULL DEFAULT '',note TEXT NOT NULL DEFAULT '',actor TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS v2_business_settings(user_id TEXT PRIMARY KEY,payload TEXT NOT NULL,version INTEGER NOT NULL,updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS v2_business_catalog_meta(item_id TEXT PRIMARY KEY REFERENCES v2_business_inventory(id),user_id TEXT NOT NULL,payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS v2_business_documents(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,number TEXT NOT NULL,type TEXT NOT NULL,payload TEXT NOT NULL,total_kobo INTEGER NOT NULL,source_invoice_id TEXT,created_at INTEGER NOT NULL,UNIQUE(user_id,number));
CREATE UNIQUE INDEX IF NOT EXISTS v2_business_one_receipt ON v2_business_documents(user_id,source_invoice_id) WHERE source_invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS v2_business_document_owner ON v2_business_documents(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS v2_business_tasks(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,title TEXT NOT NULL,done INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS v2_business_feature_requests(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL,requested_by TEXT NOT NULL,feature TEXT NOT NULL,reason TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN('pending','approved','declined')),reviewed_by TEXT,created_at INTEGER NOT NULL,reviewed_at INTEGER);
CREATE INDEX IF NOT EXISTS v2_business_feature_requests_owner ON v2_business_feature_requests(owner_id,created_at DESC);
CREATE TABLE IF NOT EXISTS v2_business_signatures(user_id TEXT PRIMARY KEY,payload TEXT NOT NULL,updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS v2_business_invites(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL,name TEXT NOT NULL,email TEXT NOT NULL,phone TEXT NOT NULL,title TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN('initiator','approver')),token_hash TEXT NOT NULL UNIQUE,expires_at INTEGER NOT NULL,accepted_by TEXT,created_at INTEGER NOT NULL,UNIQUE(owner_id,email));
CREATE TABLE IF NOT EXISTS v2_business_approvals(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL,document_id TEXT NOT NULL,initiator_id TEXT NOT NULL,approver_id TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN('awaiting_initiator','awaiting_approver','approved','rejected')),initiator_signed_at INTEGER,approver_signed_at INTEGER,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS v2_business_approval_signatures(approval_id TEXT NOT NULL REFERENCES v2_business_approvals(id),user_id TEXT NOT NULL,payload TEXT NOT NULL,signed_at INTEGER NOT NULL,PRIMARY KEY(approval_id,user_id));
