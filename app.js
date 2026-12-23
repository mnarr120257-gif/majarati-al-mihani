// تشخيص وإصلاح قراءة ملف الحساب
loadProfileFromSupabase = async function(user) {
  currentUser = user;

  const msg = document.getElementById('authMsg');

  const { data: profile, error } = await sb
    .from('profiles')
    .select('id,display_name,role,department,stars_balance')
    .eq('id', user.id)
    .single();

  if (error) {
    if (msg) {
      msg.textContent =
        'خطأ قراءة الحساب: ' +
        error.message +
        ' | Code: ' + (error.code || 'غير معروف');
    }
    console.error('Profile loading error:', error);
    return;
  }

  if (!profile) {
    if (msg) msg.textContent = 'لم يتم العثور على ملف الحساب.';
    return;
  }

  localDB.name = profile.display_name || 'طالب';
  localDB.role = profile.role || 'student';
  localDB.dept = profile.department || 'الكهرباء';
  localDB.stars = Number(profile.stars_balance || 0);

  const { data: world, error: worldError } = await sb
    .from('user_worlds')
    .select('planet_level,farm_level,house_level,owned_items')
    .eq('user_id', user.id)
    .maybeSingle();

  if (worldError) console.error('World loading error:', worldError);

  if (world) {
    localDB.world = {
      planet: world.planet_level,
      farm: world.farm_level,
      house: world.house_level
    };
    localDB.ownedItems = world.owned_items || [];
  }

  persistLocal();
  enterApp();
};
