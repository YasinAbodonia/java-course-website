# منصة شرح المواد الدراسية (Course Platform)

موقع جاهز لعرض فيديوهات الشرح وملفات المواد (PDF / Slides / Code) مع **وضع تعديل (Edit Mode) محمي بكلمة سر** ومربوط بـ **GitHub + Vercel** للاستضافة المجانية والتحديث التلقائي.

## المميزات
- **دعم أكثر من مادة**: أضف مواد جديدة ولكل مادة فيديوهاتها وملفاتها وامتحانها الخاص.
- **مشغل فيديو شامل**: يدعم فيديوهات MP4 المحلية، روابط **YouTube**، وروابط **Google Drive** تلقائياً.
- **ملفات ومذكرات المادة**: رفع ملفات PDF / PowerPoint / Word / ZIP أو إضافة روابط Google Drive.
- **وضع التعديل المحمي بكلمة سر**:
  - كلمة السر الافتراضية: `admin1234`
  - تقدر تغيرها في أي وقت من زرار `🔑 تغيير الباسورد` داخل وضع التعديل.
- **نشر مباشر على GitHub / Vercel**:
  - تقدر تعدّل وترفع ملفات من داخل الموقع مباشرة وتضغط `☁️ نشر على GitHub / Vercel` عشان التحديث ينزل لكل الطلاب أوتوماتيك.
  - أو تعدّل في الكود وتعمل `git push` و Vercel هيعمل Deploy تلقائياً.

## خطوات الربط على GitHub و Vercel (مجاناً)

### 1. إنشاء Repo على GitHub ورفع الكود
1. ادخل على [github.com/new](https://github.com/new) واعمل Repository جديد (مثلاً `java-course-website`).
2. افتح Terminal داخل فولدر المشروع وشغّل الأوامر دي (استبدل الرابط برابط الـ Repo بتاعك):
```powershell
git remote add origin https://github.com/USERNAME/java-course-website.git
git branch -M main
git push -u origin main
```

### 2. الربط مع Vercel (استضافة مجانية + تحديث تلقائي)
1. ادخل على [vercel.com](https://vercel.com) وسجّل دخول بحساب GitHub.
2. اضغط **Add New → Project** واختار الـ Repo بتاعك.
3. اضغط **Deploy** (مش محتاج أي إعدادات Build لأنه Static Site جاهز!).
4. بعد كده أي تعديل تعمله في الكود وتعمل `git push` — أو تنشره من زرار **نشر على GitHub / Vercel** في وضع التعديل — الموقع هيتحدث أوتوماتيك خلال ~20 ثانية.
