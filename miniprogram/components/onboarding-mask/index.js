Component({
  properties: {
    show: {
      type: Boolean,
      value: false
    },
    step: {
      type: Number,
      value: 0
    },
    total: {
      type: Number,
      value: 4
    },
    title: {
      type: String,
      value: ""
    },
    text: {
      type: String,
      value: ""
    },
    nextText: {
      type: String,
      value: ""
    }
  },

  methods: {
    onSkip() {
      this.triggerEvent("skip");
    },

    onNext() {
      this.triggerEvent("next");
    }
  }
});
