export function normalizeContactPhone(value) {
  if(typeof value!=='string'||value.length>40||!/^[+\d\s().-]+$/.test(value))return null;
  let phone=value.replace(/[\s().-]/g,'');
  if(phone.startsWith('0082'))phone='+82'+phone.slice(4);
  if(/^82(0?1\d{8,9})$/.test(phone))phone='+'+phone;
  if(phone.startsWith('+82'))phone='0'+phone.slice(3).replace(/^0/,'');
  if(/^(?:010\d{8}|01[16789]\d{7,8})$/.test(phone))return '+82'+phone.slice(1);
  if(/^\+[1-9]\d{7,14}$/.test(phone)&&!phone.startsWith('+82'))return phone;
  return null;
}
