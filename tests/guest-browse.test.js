import assert from 'node:assert/strict';
import test from 'node:test';
import {sheetNeedsLogin} from '../src/guest-access.js';
test('service information is public while account and payment screens require login',()=>{
 for(const screen of ['welcome-intro','shop','quick-region','quick-safety','settings','support','faq','legal','legal-view'])assert.equal(sheetNeedsLogin(screen),false,screen);
 for(const screen of ['profile','notifications','inquiry','charge','subscription-confirm','withdraw','account-transfer'])assert.equal(sheetNeedsLogin(screen),true,screen);
});
