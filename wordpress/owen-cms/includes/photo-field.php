<?php
defined('ABSPATH') || exit;

/**
 * A list of photos chosen with WordPress's own media picker, in an order the editor can drag to change.
 * The value is a comma-separated list of attachment ids in a hidden input named $name.
 */
function owen_photo_field(string $name, array $ids, string $label, ?int $exactly = null): void {
    wp_enqueue_media();
    wp_enqueue_script('owen-photo-field', plugins_url('assets/photo-field.js', __DIR__), ['jquery', 'jquery-ui-sortable'], '1.0.0', true);
    $count = $exactly ? sprintf(' <span class="description">(exactly %d)</span>', $exactly) : '';
    echo '<div class="owen-photos" data-exactly="' . esc_attr((string) $exactly) . '">';
    echo '<p><strong>' . esc_html($label) . '</strong>' . $count . '</p>';
    echo '<ul class="owen-photos-list" style="display:flex;flex-wrap:wrap;gap:8px;margin:0">';
    foreach ($ids as $id) {
        $alt = (string) get_post_meta($id, '_wp_attachment_image_alt', true);
        printf(
            '<li data-id="%d" style="cursor:move;width:96px">%s<br><small style="color:%s">%s</small></li>',
            (int) $id,
            wp_get_attachment_image($id, [96, 96]),
            $alt ? '#646970' : '#d63638',
            $alt ? esc_html(wp_trim_words($alt, 5)) : 'Needs a description (alt text)',
        );
    }
    echo '</ul>';
    printf('<input type="hidden" name="%s" value="%s">', esc_attr($name), esc_attr(implode(',', $ids)));
    echo '<p><button type="button" class="button owen-photos-choose">Choose photos</button> ';
    echo '<span class="description">Drag to reorder. Every photo needs a description, set in the media library.</span></p>';
    echo '</div>';
}
