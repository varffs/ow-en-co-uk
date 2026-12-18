/* Ow. En. photo fields: choose with the media library, drag to reorder. */
jQuery(function ($) {
  $('.owen-photos').each(function () {
    var field = $(this);
    var list = field.find('.owen-photos-list');
    var input = field.find('input[type=hidden]');
    var save = function () {
      input.val(list.children().map(function () { return $(this).data('id'); }).get().join(','));
    };
    list.sortable({ update: save });
    field.on('click', '.owen-photos-choose', function () {
      var frame = wp.media({ title: 'Choose photos', multiple: 'add', library: { type: 'image' } });
      frame.on('open', function () {
        var selection = frame.state().get('selection');
        list.children().each(function () { selection.add(wp.media.attachment($(this).data('id'))); });
      });
      frame.on('select', function () {
        list.empty();
        frame.state().get('selection').each(function (photo) {
          var p = photo.toJSON();
          var thumb = (p.sizes && (p.sizes.thumbnail || p.sizes.full)) || { url: p.url };
          var note = p.alt ? $('<small>').text(p.alt) : $('<small style="color:#d63638">').text('Needs a description (alt text)');
          list.append($('<li style="cursor:move;width:96px">').attr('data-id', p.id).append($('<img width="96">').attr('src', thumb.url), '<br>', note));
        });
        save();
      });
      frame.open();
    });
  });
});
