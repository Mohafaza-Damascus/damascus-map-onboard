<?php

namespace App\Http\Requests\Api\General\Place;

use Illuminate\Foundation\Http\FormRequest;

class PlaceGeojsonRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * القواعد هون لتوثيق المعاملات بـ Swagger فقط. التحقق الفعلي (بنفس رسائل Django)
     * بـ PlaceFilterService، لأنو Django بيتجاهل بعض القيم الغلط وبيرجّع 400 لغيرها.
     *
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            /** slugs التصنيفات الرئيسية مفصولة بفواصل @example healthcare,education */
            'categories' => ['nullable', 'string'],
            /** slugs التصنيفات الفرعية مفصولة بفواصل @example public-hospital */
            'subcategories' => ['nullable', 'string'],
            /** المعالم الثابتة بتنعرض بطبقة خاصة؛ القيمة 1 بتضمّنها بالنتيجة @example 1 */
            'include_permanent' => ['nullable', 'string'],
            /** الحد الأقصى للنقاط (الافتراضي 1500 والأعلى 5000) @example 1500 */
            'limit' => ['nullable', 'string'],
            /** معرّف التصنيف الرئيسي */
            'category_id' => ['nullable', 'string'],
            /** معرّف التصنيف الفرعي */
            'subcategory_id' => ['nullable', 'string'],
            /** معرّف الحي الإداري */
            'admin_area_id' => ['nullable', 'string'],
            /** true أو false */
            'is_verified' => ['nullable', 'string'],
            /** بحث بالاسم العربي أو الإنجليزي */
            'search' => ['nullable', 'string'],
            /** حدود الخريطة: west,south,east,north @example 36.2,33.4,36.4,33.6 */
            'bbox' => ['nullable', 'string'],
        ];
    }
}